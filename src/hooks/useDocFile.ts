import { createElement, useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react'
import { useToast } from '../ui/Toast'
import { canWriteFiles, type FileHandle, type FileLink, type FileStatus, type LinkSnapshot } from './useFileLink'
import {
  DocFileError,
  openDocFile,
  openTypesFor,
  type AnyCodec,
  type DocCodec,
  type DocKind,
  type OpenFailure,
} from '../lib/doc-file'

/*
 * A document page's file actions, shared by the MD checklist and the
 * runsheet: Open (the system picker where the browser has one, else a plain
 * file input), Save and Save as, Reload, Stop saving, the ⌘S / ⇧⌘S / ⌘O keys,
 * and the toasts that say what happened, with Undo where a document was
 * replaced. What a page does after opening (close its setup, scroll, focus)
 * it passes in as onOpened.
 */

/** What went wrong opening a file, in terms of what to do next. */
export function openErrors(words: DocKind['words'], other?: DocKind['words']): Record<OpenFailure, string> {
  const { noun } = words
  return {
    unsupported: `That file can’t be opened here. Choose a ${noun} saved from here: .md, PDF or image.`,
    'no-data': `There’s no ${noun} in that file. Open a .md, PDF or image saved from here.`,
    photo: `That image was compressed, so the ${noun} inside it is gone. Open the .md or PDF instead.`,
    newer: `That ${noun} was saved by a newer version of this page. Reload and try again.`,
    damaged: 'That file looks damaged and can’t be opened. Try saving it again.',
    'other-tool': other
      ? `That’s a ${other.noun}. Open it in the ${other.tool} tab.`
      : `That file isn’t a ${noun}. Open it in the tab it was saved from.`,
  }
}

/** The file half of DocBar's props, ready to spread. */
export interface DocBarFileProps {
  name: string | null
  status: FileStatus
  canWriteFiles: boolean
  opening: boolean
  saving: boolean
  onOpen: () => void
  onSave: () => void
  onSaveAs: () => void
  onResume: () => void
  onReload: () => void
  onUnlink: () => void
}

export interface DocFileOptions<T> {
  /** The editor's document, this render. */
  doc: T | null
  /** This page's kind of document. */
  codec: DocCodec<T>
  /**
   * Every kind of document the page recognises, its own first. A file of any
   * other kind here is refused with "open it in the … tab". Default: [codec].
   */
  codecs?: AnyCodec[]
  /** useFileLink(doc, codec) */
  file: FileLink<T>
  /** Puts a document in the editor (the reducer's replace). */
  replace: (doc: T) => void
  /** After a file's document has replaced the editor's: close the setup, scroll to the top… */
  onOpened?: (doc: T) => void
}

export interface DocFile<T> {
  openFile(f: File, handle?: FileHandle): Promise<void>
  /** Where the browser allows it, the system picker, so the file can be saved back to. */
  pickAndOpen(): Promise<void>
  onSave(as: boolean): Promise<void>
  onReload(): Promise<void>
  onUnlink(): void
  /** A toast's Undo that puts `previous` and its file link back. */
  undoTo(previous: T | null, before: LinkSnapshot): { action: { label: string; onClick: () => void } } | undefined
  opening: boolean
  saving: boolean
  /** The hidden <input type=file> for browsers without file access: render it on every screen. */
  input: ReactElement
  docBarProps: DocBarFileProps
}

export function useDocFile<T>({ doc, codec, codecs = [codec], file, replace, onOpened }: DocFileOptions<T>): DocFile<T> {
  const [opening, setOpening] = useState(false)
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const { noun } = codec.words

  /** Puts `previous` and its file link back, as Undo. */
  function undoTo(previous: T | null, before: LinkSnapshot) {
    if (!previous) return undefined
    return {
      action: {
        label: 'Undo',
        onClick: () => {
          replace(previous)
          file.restore(before)
        },
      },
    }
  }

  async function openFile(f: File, handle?: FileHandle) {
    setOpening(true)
    try {
      const found = await openDocFile(f, codecs)
      // Another tool's document, which this page also knows how to read.
      if (found.codec !== codec) throw new DocFileError('other-tool', noun, found.codec.words)
      const opened = found.doc as T
      const { editable } = found
      await file.flush()
      const previous = doc
      const before = file.snapshot()
      // Relink in the same tick as the swap, so auto-save can never write the
      // opened document into the previous file.
      const linking = handle && editable ? file.adopt(handle, f, opened) : (file.unlink(), null)
      replace(opened)
      onOpened?.(opened)
      const linked = await linking
      const label = codec.label?.(opened)
      toast(
        'success',
        linked
          ? `Opened ${f.name}. Changes save to it automatically.`
          : label === undefined
            ? `Opened the ${noun}.`
            : `Opened the ${noun} for ${label}.`,
        undoTo(previous, before),
      )
    } catch (e) {
      const failed = e instanceof DocFileError ? e : null
      toast('error', openErrors(codec.words, failed?.other)[failed?.reason ?? 'damaged'])
    } finally {
      setOpening(false)
    }
  }

  async function pickAndOpen() {
    if (!canWriteFiles) {
      inputRef.current?.click()
      return
    }
    let handle: FileHandle
    try {
      ;[handle] = await window.showOpenFilePicker!({ types: openTypesFor(codec), multiple: false })
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') toast('error', 'Couldn’t open the file picker. Try again.')
      return
    }
    await openFile(await handle.getFile(), handle)
  }

  async function onSave(as: boolean) {
    if (!doc) return
    const wasLinked = !!file.name
    setSaving(true)
    const { result, name } = await (as ? file.saveAs() : file.save())
    setSaving(false)
    if (result === 'downloaded') {
      toast('success', `Saved ${name} to your downloads. Open it here any time to keep editing.`)
    } else if (result === 'saved' && (as || !wasLinked)) {
      toast('success', `Saved ${name}. From now on, changes save to it automatically.`)
    } else if (result === 'failed') {
      toast('error', 'Couldn’t save the file. Try again, or save it as a new file.')
    }
  }

  async function onReload() {
    const handle = file.handle()
    if (handle) await openFile(await handle.getFile(), handle)
  }

  function onUnlink() {
    const name = file.name
    file.unlink()
    toast('info', `Stopped saving to ${name}. The ${noun} stays saved in this browser.`)
  }

  // ⌘/Ctrl+S saves, ⇧ for a new file; ⌘/Ctrl+O opens. Through a ref, so the
  // listener always calls this render's handlers.
  const keys = useRef({ save: () => {}, saveAs: () => {}, open: () => {} })
  keys.current = { save: () => onSave(false), saveAs: () => onSave(true), open: pickAndOpen }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Not while an IME is mid-word: its keys are not ours.
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.isComposing) return
      const k = e.key.toLowerCase()
      if (k === 's') {
        e.preventDefault()
        if (e.shiftKey) keys.current.saveAs()
        else keys.current.save()
      } else if (k === 'o' && !e.shiftKey) {
        e.preventDefault()
        keys.current.open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Browsers without file access: a plain picker. Rendered on every screen.
  const input = createElement('input', {
    ref: inputRef,
    type: 'file',
    hidden: true,
    accept: codec.openAccept,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0]
      // Cleared so picking the same file again still fires a change.
      e.target.value = ''
      if (f) openFile(f)
    },
  })

  return {
    openFile,
    pickAndOpen,
    onSave,
    onReload,
    onUnlink,
    undoTo,
    opening,
    saving,
    input,
    docBarProps: {
      name: file.name,
      status: file.status,
      canWriteFiles,
      opening,
      saving,
      onOpen: pickAndOpen,
      onSave: () => onSave(false),
      onSaveAs: () => onSave(true),
      onResume: file.resume,
      onReload,
      onUnlink,
    },
  }
}
