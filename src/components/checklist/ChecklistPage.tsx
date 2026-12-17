import { useEffect, useId, useRef, useState } from 'react'
import {
  IconEye,
  IconLayoutList,
  IconListDetails,
  IconPlus,
} from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Segmented } from '../../ui/controls'
import { useToast } from '../../ui/Toast'
import { fieldNavKeyDown, focusField, navFields } from '../../ui/fieldNav'
import { blockKeyDown } from '../../ui/blockNav'
import { isMac } from '../../ui/platform'
import { useChecklist } from '../../hooks/useChecklist'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { canWriteFiles, useFileLink, type FileHandle } from '../../hooks/useFileLink'
import SkeletonSetup from './SkeletonSetup'
import SetBlock from './SetBlock'
import ExportPanel from './ExportPanel'
import FileBar from './FileBar'
import { buildBlank, buildSkeleton, longDate, newSet, type Checklist } from '../../lib/checklist'
import {
  ChecklistFileError,
  OPEN_ACCEPT,
  OPEN_TYPES,
  openChecklistFile,
  type OpenFailure,
} from '../../lib/checklist-file'

type View = 'edit' | 'preview'

// What went wrong, in terms of what to do next.
const OPEN_ERRORS: Record<OpenFailure, string> = {
  unsupported: 'That file can’t be opened here. Choose a checklist saved from here: .md, PDF or image.',
  'no-data': 'There’s no checklist in that file. Open a .md, PDF or image saved from here.',
  photo: 'That image was compressed, so the checklist inside it is gone. Open the .md or PDF instead.',
  newer: 'That checklist was saved by a newer version of this page. Reload and try again.',
  damaged: 'That file looks damaged and can’t be opened. Try saving it again.',
}

export default function ChecklistPage() {
  const { checklist, dispatch, template, saveTemplate, setChurch } = useChecklist()
  const file = useFileLink(checklist)
  const [setupOpen, setSetupOpen] = useState(false)
  const [view, setView] = useState<View>('edit')
  const [opening, setOpening] = useState(false)
  // A set just added with "Add a set": its name takes focus.
  const [addedSet, setAddedSet] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const wide = useMediaQuery('(min-width: 64rem)')
  const toast = useToast()
  const topRef = useRef<HTMLDivElement>(null)
  const exportRef = useRef<HTMLElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)
  const addSetRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const ids = { date: useId(), title: useId(), church: useId() }

  /** Puts `previous` and its file link back, as Undo. */
  function undoTo(previous: Checklist | null, before: ReturnType<typeof file.snapshot>) {
    if (!previous) return undefined
    return {
      action: {
        label: 'Undo',
        onClick: () => {
          dispatch({ type: 'replace', checklist: previous })
          file.restore(before)
        },
      },
    }
  }

  async function openFile(f: File, handle?: FileHandle) {
    setOpening(true)
    try {
      const { checklist: opened, editable } = await openChecklistFile(f)
      await file.flush()
      const previous = checklist
      const before = file.snapshot()
      // Relink in the same tick as the swap, so auto-save can never write the
      // opened checklist into the previous file.
      const linking = handle && editable ? file.adopt(handle, f, opened) : (file.unlink(), null)
      dispatch({ type: 'replace', checklist: opened })
      setSetupOpen(false)
      setView('edit')
      window.scrollTo({ top: 0 })
      const linked = await linking
      toast(
        'success',
        linked
          ? `Opened ${f.name}. Changes save to it automatically.`
          : `Opened the checklist for ${longDate(opened.date)}.`,
        undoTo(previous, before),
      )
    } catch (e) {
      toast('error', OPEN_ERRORS[e instanceof ChecklistFileError ? e.reason : 'damaged'])
    } finally {
      setOpening(false)
    }
  }

  /** Where the browser allows it, the system picker, so the file can be saved back to. */
  async function pickAndOpen() {
    if (!canWriteFiles) {
      inputRef.current?.click()
      return
    }
    let handle: FileHandle
    try {
      ;[handle] = await window.showOpenFilePicker!({ types: OPEN_TYPES, multiple: false })
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') toast('error', 'Couldn’t open the file picker. Try again.')
      return
    }
    await openFile(await handle.getFile(), handle)
  }

  async function onSave(as: boolean) {
    if (!checklist) return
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
    toast('info', `Stopped saving to ${name}. The checklist stays saved in this browser.`)
  }

  function show(next: View) {
    setView(next)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    topRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  /** Phone: switch to the export view. Wide: the panel is already on screen, so point at it. */
  function onExport() {
    if (!wide) return show('preview')
    const panel = exportRef.current
    if (!panel) return
    const first = panel.querySelector<HTMLButtonElement>('.mdpreview__actions .btn')
    first?.focus({ preventScroll: true })
    first?.scrollIntoView({ block: 'nearest' })
    panel.dataset.attention = ''
    setTimeout(() => delete panel.dataset.attention, 900)
  }

  function onNew() {
    setSetupOpen(true)
    window.scrollTo({ top: 0 })
  }

  // ⌘/Ctrl+S saves, ⇧ for a new file; ⌘/Ctrl+O opens. Through a ref, so the
  // listener always calls this render's handlers.
  const keys = useRef({ save: () => {}, saveAs: () => {}, open: () => {} })
  keys.current = { save: () => onSave(false), saveAs: () => onSave(true), open: pickAndOpen }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return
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

  // Browsers without file access: a plain picker. Rendered on both screens.
  const input = (
    <input
      ref={inputRef}
      type="file"
      hidden
      accept={OPEN_ACCEPT}
      onChange={(e) => {
        const f = e.target.files?.[0]
        // Cleared so picking the same file again still fires a change.
        e.target.value = ''
        if (f) openFile(f)
      }}
    />
  )

  if (!checklist || setupOpen) {
    return (
      <>
        <SkeletonSetup
          template={template}
          canCancel={!!checklist}
          onOpen={pickAndOpen}
          opening={opening}
          onCancel={() => {
            setSetupOpen(false)
            window.scrollTo({ top: 0 })
          }}
          onCreate={async (tpl, meta) => {
            const previous = checklist
            await file.flush()
            const before = file.snapshot()
            saveTemplate(tpl)
            // A new checklist isn't the old one's file.
            file.unlink()
            dispatch({
              type: 'replace',
              checklist: tpl.start === 'blank' ? buildBlank(tpl.church, meta) : buildSkeleton(tpl, meta),
            })
            setSetupOpen(false)
            setView('edit')
            // The Create button sits at the foot of a long form; start the new
            // checklist from its top.
            window.scrollTo({ top: 0 })
            if (previous) toast('info', 'Started a new checklist.', undoTo(previous, before))
          }}
        />
        {input}
      </>
    )
  }

  const songs = checklist.sets.flatMap((s) => s.items).filter((i) => i.kind === 'song')
  const anyOpen = songs.some((s) => s.kind === 'song' && !s.collapsed)

  return (
    <div className="md" ref={topRef}>
      {input}
      {!wide && (
        <div className="md__switch">
          <Segmented<View>
            label="Show"
            value={view}
            onChange={setView}
            options={[
              { value: 'edit', label: 'Edit' },
              { value: 'preview', label: 'Preview & export' },
            ]}
          />
        </div>
      )}

      <div className="md__layout" data-view={wide ? 'both' : view}>
        {/* Blocks select with Esc and the arrows (blockNav); Enter and ↑/↓ move
            between the writing fields (fieldNav). */}
        <div
          className="md__editor"
          data-nav-scope
          ref={editorRef}
          onKeyDown={(e) => {
            blockKeyDown(e)
            fieldNavKeyDown(e)
          }}
        >
          <div className="mdmeta">
            <FileBar
              name={file.name}
              status={file.status}
              canWriteFiles={canWriteFiles}
              opening={opening}
              saving={saving}
              onNew={onNew}
              onOpen={pickAndOpen}
              onSave={() => onSave(false)}
              onSaveAs={() => onSave(true)}
              onExport={onExport}
              onResume={file.resume}
              onReload={onReload}
              onUnlink={onUnlink}
            />
            <p className="mdmeta__lede">Add only what the band needs to know.</p>
            <div className="mdmeta__fields">
              <div className="field">
                <label className="field__label" htmlFor={ids.date}>
                  Sunday
                </label>
                <input
                  id={ids.date}
                  className="input"
                  type="date"
                  value={checklist.date}
                  onChange={(e) => dispatch({ type: 'meta', patch: { date: e.target.value } })}
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor={ids.title}>
                  Occasion <span className="field__optional">optional</span>
                </label>
                <input
                  id={ids.title}
                  className="input"
                  data-nav="line"
                  enterKeyHint="next"
                  value={checklist.title}
                  placeholder="e.g. Christmas Sunday"
                  onChange={(e) => dispatch({ type: 'meta', patch: { title: e.target.value } })}
                />
              </div>
              <div className="field mdmeta__wide">
                <label className="field__label" htmlFor={ids.church}>
                  Church or team name <span className="field__optional">optional</span>
                </label>
                <input
                  id={ids.church}
                  className="input"
                  data-nav="line"
                  enterKeyHint="next"
                  value={checklist.church}
                  placeholder="Printed at the top of the sheet"
                  onChange={(e) => setChurch(e.target.value)}
                />
              </div>
            </div>
            {songs.length > 0 && (
              <div className="mdmeta__toolbar">
                <Button
                  size="sm"
                  variant="ghost"
                  leftSection={
                    anyOpen ? (
                      <IconLayoutList size={16} aria-hidden="true" />
                    ) : (
                      <IconListDetails size={16} aria-hidden="true" />
                    )
                  }
                  onClick={() => dispatch({ type: 'collapseAll', collapsed: anyOpen })}
                >
                  {anyOpen ? 'Collapse all songs' : 'Expand all songs'}
                </Button>
              </div>
            )}
            <KeyHints />
          </div>

          {checklist.sets.map((set, i) => (
            <SetBlock
              key={set.id}
              autoFocus={set.id === addedSet}
              checklist={checklist}
              set={set}
              index={i}
              songParts={template.start === 'blank' ? [] : template.songParts}
              dispatch={dispatch}
              onLeave={() => {
                // Out of set i: the next set's name, else "Add a set".
                const next = editorRef.current?.querySelectorAll(':scope > .mdset')[i + 1]
                const field = next ? navFields(next)[0] : undefined
                if (field) focusField(field, 'end')
                else addSetRef.current?.focus()
              }}
            />
          ))}

          <div className="md__foot">
            <Button
              ref={addSetRef}
              data-block-nav
              variant="secondary"
              leftSection={<IconPlus size={16} aria-hidden="true" />}
              onClick={() => {
                const set = newSet('')
                setAddedSet(set.id)
                dispatch({ type: 'addSet', set })
              }}
            >
              Add a set
            </Button>
            {!wide && (
              <Button
                variant="primary"
                leftSection={<IconEye size={16} aria-hidden="true" />}
                onClick={() => show('preview')}
              >
                Preview & export
              </Button>
            )}
          </div>
        </div>

        <aside className="md__preview" aria-label="Preview and export" ref={exportRef}>
          <ExportPanel checklist={checklist} visible={wide || view === 'preview'} />
        </aside>
      </div>
    </div>
  )
}

const K = (props: { children: string }) => <kbd className="kbd">{props.children}</kbd>

/** The editor's keys, where there's a keyboard to press them on. */
function KeyHints() {
  const shift = isMac ? '⇧' : 'Shift'
  const alt = isMac ? '⌥' : 'Alt'
  return (
    <div className="mdkeys">
      <div className="mdkeys__row">
        <span className="mdkeys__label" id="mdkeys-writing">
          Writing
        </span>
        <ul aria-labelledby="mdkeys-writing">
          <li>
            <K>Enter</K> next or new part
          </li>
          <li>
            <K>Enter</K>
            <K>Enter</K> next song
          </li>
          <li>
            <K>{shift}</K>
            <K>Enter</K> line break
          </li>
          <li>
            <K>↑</K>
            <K>↓</K> fields
          </li>
        </ul>
      </div>
      <div className="mdkeys__row">
        <span className="mdkeys__label" id="mdkeys-blocks">
          Blocks
        </span>
        <ul aria-labelledby="mdkeys-blocks">
          <li>
            <K>Esc</K> select
          </li>
          <li>
            <K>↑</K>
            <K>↓</K> previous, next
          </li>
          <li>
            <K>Enter</K> go in
          </li>
          <li>
            <K>Delete</K> remove
          </li>
          <li>
            <K>{alt}</K>
            <K>↑</K>
            <K>↓</K> move
          </li>
        </ul>
      </div>
    </div>
  )
}
