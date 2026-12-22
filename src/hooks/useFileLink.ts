import { useCallback, useEffect, useRef, useState } from 'react'
import type { Checklist } from '../lib/checklist'
import { checklistCodec } from '../lib/checklist-file'
import { docMarkdownName, downloadFiles, type DocCodec, type PickerType } from '../lib/doc-file'
import { idbDelete, idbGet, idbSet } from '../lib/idb'

/*
 * Keeps a document's Markdown file in step with the editor, the way draw.io
 * saves to a file on the device. The codec says how the document is written
 * (its Markdown, its file name) and where the link is remembered, so the MD
 * checklist and the runsheet each keep their own file.
 *
 * Where the browser can write files (the File System Access API: Chrome and
 * Edge on a computer), Save picks a file once and every edit after that is
 * written to it, a moment after typing stops. The link survives a reload;
 * the browser may ask once to allow editing again. Elsewhere (phones,
 * Safari, Firefox) a page can't write back to a file, so Save downloads a
 * copy, and the document keeps saving in the browser as it always has.
 *
 * It never overwrites a file someone else changed: each write first checks
 * the file is still the one this page last wrote.
 */

type Permission = 'granted' | 'denied' | 'prompt'

interface FileHandle extends FileSystemFileHandle {
  queryPermission?(d: { mode: 'readwrite' }): Promise<Permission>
  requestPermission?(d: { mode: 'readwrite' }): Promise<Permission>
}

declare global {
  interface Window {
    showSaveFilePicker?(options?: { suggestedName?: string; types?: PickerType[] }): Promise<FileHandle>
    showOpenFilePicker?(options?: { types?: PickerType[]; multiple?: boolean }): Promise<FileHandle[]>
  }
}

export type { FileHandle }

/** Pages in an iframe or on plain http can't use the pickers, even in Chrome. */
export const canWriteFiles =
  typeof window !== 'undefined' &&
  typeof window.showSaveFilePicker === 'function' &&
  typeof window.showOpenFilePicker === 'function' &&
  window.isSecureContext &&
  window.self === window.top

export type FileStatus =
  /** No file: kept in this browser only. */
  | 'browser'
  /** Edits waiting for typing to pause, or being written. */
  | 'saving'
  | 'saved'
  /** After a reload the browser wants a click before editing the file again. */
  | 'paused'
  /** The file was changed by something else since this page last wrote it. */
  | 'conflict'
  /** Moved, renamed or deleted. */
  | 'missing'
  | 'error'

export interface SaveResult {
  result: 'saved' | 'downloaded' | 'cancelled' | 'failed'
  name?: string
}

interface Link {
  handle: FileHandle
  name: string
}

/** What Undo needs to put the file link back as it was. */
export interface LinkSnapshot {
  link: Link | null
  known: number | null
  status: FileStatus
}

const DEBOUNCE_MS = 800

/** The checklist's Markdown file name: 'MD-checklist_2026-12-20.md'. */
export const markdownName = (c: Checklist) => docMarkdownName(checklistCodec, c)

/** What useFileLink gives a page: the link's state and what can be done with it. */
export interface FileLink<T> {
  /** The linked file's name, or null when the document is kept in the browser only. */
  name: string | null
  status: FileStatus
  /** Ctrl+S: write now. Asks for permission again, or for a file, if it has to. */
  save(): Promise<SaveResult>
  /** Save picks a new file, then keeps saving to it. */
  saveAs(): Promise<SaveResult>
  /** "Resume" after a reload: ask once, then catch the file up. */
  resume(): Promise<void>
  /** After opening a Markdown file from the picker: keep saving to that file. */
  adopt(handle: FileHandle, file: File, opened: T): Promise<boolean>
  unlink(): void
  /** Write anything still waiting before the editor switches document. */
  flush(): Promise<void>
  snapshot(): LinkSnapshot
  restore(s: LinkSnapshot): void
  handle(): FileHandle | null
}

async function permission(handle: FileHandle, ask: boolean): Promise<Permission> {
  const mode = { mode: 'readwrite' } as const
  if (!handle.queryPermission) return 'granted' // older Chromium: try the write and see
  const state = await handle.queryPermission(mode)
  if (state === 'granted' || !ask || !handle.requestPermission) return state
  return handle.requestPermission(mode)
}

const errorName = (e: unknown) => (e as DOMException | undefined)?.name

export function useFileLink<T>(doc: T | null, codec: DocCodec<T>): FileLink<T> {
  const [link, setLinkState] = useState<Link | null>(null)
  const [status, setStatusState] = useState<FileStatus>('browser')

  const linkRef = useRef<Link | null>(null)
  const statusRef = useRef<FileStatus>('browser')
  /** lastModified of the file as this page last wrote or read it. */
  const known = useRef<number | null>(null)
  /** The document the file already holds: no write until it changes. */
  const baseline = useRef<T | null>(doc)
  const latest = useRef(doc)
  latest.current = doc
  // A module constant in practice; read through a ref so the callbacks stay put.
  const codecRef = useRef(codec)
  codecRef.current = codec
  /** Writes run one at a time, in order. */
  const queue = useRef<Promise<void>>(Promise.resolve())

  const setStatus = useCallback((s: FileStatus) => {
    statusRef.current = s
    setStatusState(s)
  }, [])

  const setLink = useCallback((l: Link | null) => {
    linkRef.current = l
    setLinkState(l)
    const key = codecRef.current.linkKey
    const stored = l ? idbSet(key, { handle: l.handle, known: known.current }) : idbDelete(key)
    stored.catch(() => {
      /* IndexedDB blocked: the link just won't survive a reload */
    })
  }, [])

  /** Writes the latest document to the linked file. `force` skips the conflict check. */
  const write = useCallback(
    (force = false) => {
      const run = async () => {
        const l = linkRef.current
        const c = latest.current
        if (!l || !c) return
        if (!force && c === baseline.current) {
          if (statusRef.current === 'saving') setStatus('saved')
          return
        }
        setStatus('saving')
        try {
          if ((await permission(l.handle, false)) !== 'granted') return setStatus('paused')
          const md = codecRef.current.toMarkdown(c)
          let unchanged = false
          if (!force) {
            const now = await l.handle.getFile()
            if (known.current !== null && now.lastModified !== known.current) return setStatus('conflict')
            // After a reload or an Undo the file often holds this already.
            unchanged = (await now.text()) === md
            if (unchanged) known.current = now.lastModified
          }
          if (!unchanged) {
            const w = await l.handle.createWritable()
            await w.write(md)
            await w.close()
            known.current = (await l.handle.getFile()).lastModified
          }
          baseline.current = c
          idbSet(codecRef.current.linkKey, { handle: l.handle, known: known.current }).catch(() => {})
          // More typing while this wrote: its own timer will write again.
          setStatus(latest.current === c ? 'saved' : 'saving')
        } catch (e) {
          setStatus(errorName(e) === 'NotFoundError' ? 'missing' : 'error')
        }
      }
      queue.current = queue.current.then(run, run)
      return queue.current
    },
    [setStatus],
  )

  // Auto-save: a moment after the last edit, if a file is linked and writable.
  useEffect(() => {
    if (!linkRef.current || !doc || doc === baseline.current) return
    if (['paused', 'conflict', 'missing'].includes(statusRef.current)) return
    setStatus('saving')
    const t = setTimeout(() => {
      if (!['paused', 'conflict', 'missing'].includes(statusRef.current)) write()
    }, DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [doc, link, write, setStatus])

  // A link from an earlier visit. Writing needs permission again unless the
  // browser kept it; then catch the file up if the last edits didn't reach it.
  useEffect(() => {
    if (!canWriteFiles) return
    let live = true
    ;(async () => {
      const stored = await idbGet<{ handle: FileHandle; known: number | null }>(codecRef.current.linkKey)
      if (!live || !stored?.handle) return
      known.current = stored.known
      baseline.current = null
      linkRef.current = { handle: stored.handle, name: stored.handle.name }
      setLinkState(linkRef.current)
      const p = await permission(stored.handle, false)
      if (!live) return
      if (p === 'granted') write()
      else setStatus('paused')
    })().catch(() => {})
    return () => {
      live = false
    }
  }, [write, setStatus])

  const written = () => statusRef.current === 'saved' || statusRef.current === 'saving'

  /** Save picks a new file, then keeps saving to it. */
  const saveAs = useCallback(async (): Promise<SaveResult> => {
    const c = latest.current
    if (!c) return { result: 'failed' }
    const { current: kind } = codecRef
    const name = docMarkdownName(kind, c)
    if (!canWriteFiles) {
      await downloadFiles([new File([kind.toMarkdown(c)], name, { type: 'text/markdown' })], name)
      return { result: 'downloaded', name }
    }
    let handle: FileHandle
    try {
      handle = await window.showSaveFilePicker!({ suggestedName: name, types: kind.pickerTypes })
    } catch (e) {
      return { result: errorName(e) === 'AbortError' ? 'cancelled' : 'failed' }
    }
    known.current = null
    setLink({ handle, name: handle.name })
    await write(true)
    return { result: written() ? 'saved' : 'failed', name: handle.name }
  }, [setLink, write])

  /** Ctrl+S: write now. Asks for permission again, or for a file, if it has to. */
  const save = useCallback(async (): Promise<SaveResult> => {
    const l = linkRef.current
    if (!l || statusRef.current === 'missing') return saveAs()
    if ((await permission(l.handle, true).catch(() => 'denied')) !== 'granted') {
      // Declined the browser's prompt: nothing to report, the bar says paused.
      setStatus('paused')
      return { result: 'cancelled', name: l.name }
    }
    // An explicit Save over a file changed elsewhere means "mine wins".
    await write(true)
    return { result: written() ? 'saved' : 'failed', name: l.name }
  }, [saveAs, write, setStatus])

  /** "Resume" after a reload: ask once, then catch the file up. */
  const resume = useCallback(async () => {
    const l = linkRef.current
    if (!l) return
    if ((await permission(l.handle, true).catch(() => 'denied')) !== 'granted') return
    setStatus('saving')
    write()
  }, [write, setStatus])

  /** After opening a Markdown file from the picker: keep saving to that file. */
  const adopt = useCallback(
    async (handle: FileHandle, file: File, opened: T): Promise<boolean> => {
      known.current = file.lastModified
      baseline.current = opened
      setLink({ handle, name: handle.name })
      const p = await permission(handle, true).catch(() => 'prompt' as const)
      setStatus(p === 'granted' ? 'saved' : 'paused')
      return p === 'granted'
    },
    [setLink, setStatus],
  )

  const unlink = useCallback(() => {
    known.current = null
    setLink(null)
    setStatus('browser')
  }, [setLink, setStatus])

  /** Write anything still waiting before the editor switches document. */
  const flush = useCallback(async () => {
    if (linkRef.current && statusRef.current === 'saving') await write()
  }, [write])

  const snapshot = useCallback(
    (): LinkSnapshot => ({ link: linkRef.current, known: known.current, status: statusRef.current }),
    [],
  )

  const restore = useCallback(
    (s: LinkSnapshot) => {
      known.current = s.known
      // Whatever Undo brings back gets written (and checked) like any edit.
      baseline.current = null
      setLink(s.link)
      setStatus(s.link ? (s.status === 'saved' ? 'saving' : s.status) : 'browser')
    },
    [setLink, setStatus],
  )

  const handle = useCallback(() => linkRef.current?.handle ?? null, [])

  return {
    name: link?.name ?? null,
    status,
    save,
    saveAs,
    resume,
    adopt,
    unlink,
    flush,
    snapshot,
    restore,
    handle,
  }
}
