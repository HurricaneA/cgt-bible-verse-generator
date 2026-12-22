import { useEffect, useId, useRef, useState } from 'react'
import { IconChevronRight, IconEye, IconPlus } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { TabList } from '../../ui/Tabs'
import { useToast } from '../../ui/Toast'
import { fieldNavKeyDown, focusField, navFields } from '../../ui/fieldNav'
import { blockKeyDown } from '../../ui/blockNav'
import { isMac } from '../../ui/platform'
import { useChecklist } from '../../hooks/useChecklist'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useFileLink } from '../../hooks/useFileLink'
import { useDocFile } from '../../hooks/useDocFile'
import SkeletonSetup from './SkeletonSetup'
import SetBlock from './SetBlock'
import ExportPanel from './ExportPanel'
import SheetPanel from './SheetPanel'
import DocBar from '../doc/DocBar'
import { K, KeyHints, useKeysOpen } from '../doc/KeyHints'
import DateField from '../doc/DateField'
import { SheetContext, type ActiveSection } from './sheetContext'
import { placeSheets } from '../../lib/chordsheet'
import { buildBlank, buildSkeleton, longDate, newSet } from '../../lib/checklist'
import { checklistCodec } from '../../lib/checklist-file'

type View = 'edit' | 'preview'
/** What the preview pane shows: the band's checklist, or a song's chord sheet. */
type Pane = 'checklist' | 'sheet'

export default function ChecklistPage() {
  const { checklist, dispatch, template, saveTemplate, setChurch } = useChecklist()
  const file = useFileLink(checklist, checklistCodec)
  const [setupOpen, setSetupOpen] = useState(false)
  const [view, setView] = useState<View>('edit')
  // A set just added with "Add a set": its name takes focus.
  const [addedSet, setAddedSet] = useState<string | null>(null)
  const [pane, setPane] = useState<Pane>('checklist')
  // The song whose chord sheet the pane shows: the last one opened or worked on.
  const [sheetSong, setSheetSong] = useState<string | null>(null)
  // The section being worked on, in a card or in the sheet's Markdown.
  const [activeSection, setActiveSection] = useState<ActiveSection | null>(null)
  const wide = useMediaQuery('(min-width: 64rem)')
  // The shortcuts are only offered where there's a keyboard to press them on.
  const keyboard = useMediaQuery('(hover: hover) and (pointer: fine)')
  const [keysOpen, setKeysOpen] = useKeysOpen('tamil-bible-md-keys-open')
  // The checklist whose details (date, occasion, church) were last set open or shut.
  const [detailsFor, setDetailsFor] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const toast = useToast()
  const topRef = useRef<HTMLDivElement>(null)
  // The pane's own scroller on a wide screen.
  const exportRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)
  const addSetRef = useRef<HTMLButtonElement>(null)
  const ids = {
    date: useId(),
    title: useId(),
    church: useId(),
    details: useId(),
    keys: useId(),
    view: useId(),
    pane: useId(),
  }
  // Counts every move of the active section, so each one is seen as new.
  const activeNonce = useRef(0)
  // A checklist just created: its first song's name takes the caret.
  const focusFirstSong = useRef(false)

  // Open, Save, Reload, Stop saving, their keys and toasts: shared with the runsheet.
  const docFile = useDocFile({
    doc: checklist,
    codec: checklistCodec,
    file,
    replace: (opened) => dispatch({ type: 'replace', checklist: opened }),
    onOpened: () => {
      setSetupOpen(false)
      setView('edit')
      window.scrollTo({ top: 0 })
    },
  })
  const { undoTo, pickAndOpen, opening, input } = docFile

  function show(next: View) {
    setView(next)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    topRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  /** Phone: switch to the export view. Wide: the panel is already on screen, so point at it. */
  function onExport() {
    setPane('checklist')
    if (!wide) return show('preview')
    // After the pane has switched back from a chord sheet, if it was showing one.
    setTimeout(() => {
      const actions = exportRef.current?.querySelector<HTMLElement>('.mdpreview__actions')
      if (!actions) return
      const first = actions.querySelector<HTMLButtonElement>('.btn')
      first?.focus({ preventScroll: true })
      first?.scrollIntoView({ block: 'nearest' })
      // A pointer press leaves no focus ring, so the row is outlined a moment.
      actions.dataset.attention = ''
      setTimeout(() => delete actions.dataset.attention, 1200)
    })
  }

  function onNew() {
    setSetupOpen(true)
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    if (!focusFirstSong.current || !checklist || setupOpen) return
    focusFirstSong.current = false
    const name = editorRef.current?.querySelector<HTMLTextAreaElement>('.song__name')
    if (name) focusField(name, 'end')
  })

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
          onCreate={async (tpl, meta, picked) => {
            const previous = checklist
            await file.flush()
            const before = file.snapshot()
            saveTemplate(tpl)
            // A new checklist isn't the old one's file.
            file.unlink()
            const built = tpl.start === 'blank' ? buildBlank(tpl.church, meta) : buildSkeleton(tpl, meta)
            dispatch({
              type: 'replace',
              // Picked chord sheets fill the songs in running order.
              checklist: picked.length
                ? placeSheets(built, picked, tpl.start === 'blank' ? [] : tpl.songParts)
                : built,
            })
            setSetupOpen(false)
            setView('edit')
            // The Create button sits at the foot of a long form; start the new
            // checklist from its top, writing the first song's name.
            window.scrollTo({ top: 0 })
            focusFirstSong.current = true
            if (previous) toast('info', 'Started a new checklist.', undoTo(previous, before))
          }}
        />
        {input}
      </>
    )
  }

  // A new checklist with nothing but its date opens its details; one that has
  // them shows them as a line, under the date it already shows.
  if (detailsFor !== checklist.id) {
    setDetailsFor(checklist.id)
    setDetailsOpen(!checklist.title.trim() && !checklist.church.trim())
  }

  const songs = checklist.sets.flatMap((s) => s.items).filter((i) => i.kind === 'song')
  const anyOpen = songs.some((s) => s.kind === 'song' && !s.collapsed)
  const sheets = songs.filter((s) => s.kind === 'song' && s.sheet)
  const showSheet = pane === 'sheet' && sheets.length > 0

  /** A song's chord sheet in the preview pane; on a phone, the preview view. */
  const sheetLink = {
    wide,
    active: activeSection,
    setActive(songId: string, sectionId: string, from: ActiveSection['from']) {
      setActiveSection((a) =>
        a && a.songId === songId && a.sectionId === sectionId && a.from === from
          ? a
          : { songId, sectionId, from, nonce: ++activeNonce.current },
      )
    },
    clear() {
      setActiveSection(null)
    },
    open(songId: string) {
      setSheetSong(songId)
      setPane('sheet')
      if (!wide) show('preview')
      else exportRef.current?.scrollTo({ top: 0 })
    },
  }

  const docBar = (
    <DocBar
      {...docFile.docBarProps}
      title={longDate(checklist.date)}
      subtitle={checklist.title}
      newHint="Start next week’s checklist from your usual service shape"
      openHint="Open a checklist"
      exportHint="PDF, images or WhatsApp text for the band"
      onNew={onNew}
      onExport={onExport}
      shortcuts={
        wide && keyboard
          ? {
              open: keysOpen,
              panelId: ids.keys,
              onToggle: () => setKeysOpen(!keysOpen),
            }
          : undefined
      }
    />
  )

  const paneTabs = sheets.length > 0
  const paneValue: Pane = showSheet ? 'sheet' : 'checklist'
  // On a phone the editor and the pane are the two panels of the view tabs.
  const viewPanel = (v: View) =>
    wide ? {} : { role: 'tabpanel', id: `${ids.view}-panel-${v}`, 'aria-labelledby': `${ids.view}-tab-${v}` }
  const panePanel = (v: Pane) =>
    paneTabs ? { role: 'tabpanel', id: `${ids.pane}-panel-${v}`, 'aria-labelledby': `${ids.pane}-tab-${v}` } : {}

  return (
    <SheetContext.Provider value={sheetLink}>
    <div className="md" ref={topRef}>
      {input}
      {/* A phone shows one side at a time: the file, then which side. */}
      {!wide && (
        <div className="md__top">
          {docBar}
          <div className="md__switch">
            <TabList<View>
              id={ids.view}
              label="Show"
              value={view}
              onChange={setView}
              tabs={[
                { value: 'edit', label: 'Edit' },
                { value: 'preview', label: 'Preview & export' },
              ]}
            />
          </div>
        </div>
      )}

      <div className="md__layout" data-view={wide ? 'both' : view}>
        {/* Blocks select with Esc and the arrows (blockNav); Enter and ↑/↓ move
            between the writing fields (fieldNav). */}
        <div
          className="md__editor"
          {...viewPanel('edit')}
          data-nav-scope
          ref={editorRef}
          onKeyDown={(e) => {
            blockKeyDown(e)
            fieldNavKeyDown(e)
          }}
          // Working on a song with a chord sheet brings its sheet into the pane.
          onFocus={(e) => {
            const id = (e.target as HTMLElement).closest<HTMLElement>('[data-song-id]')?.dataset.songId
            if (id && id !== sheetSong && sheets.some((s) => s.id === id)) setSheetSong(id)
          }}
        >
          {wide && docBar}
          {wide && keyboard && (
            <div className="mdkeys-region" id={ids.keys} hidden={!keysOpen}>
              {keysOpen && <ChecklistKeys />}
            </div>
          )}

          <div className="mddetails" data-open={detailsOpen || undefined}>
            <div className="mddetails__line">
              {!detailsOpen && checklist.church.trim() && (
                <span className="mddetails__church">{checklist.church.trim()}</span>
              )}
              <button
                type="button"
                className="mddetails__toggle"
                aria-expanded={detailsOpen}
                aria-controls={ids.details}
                onClick={() => setDetailsOpen(!detailsOpen)}
              >
                {detailsOpen ? 'Hide details' : 'Edit details'}
                <IconChevronRight size={14} className="mddetails__chevron" aria-hidden="true" />
              </button>
            </div>
            <div className="mddetails__fields" id={ids.details} hidden={!detailsOpen}>
              {detailsOpen && (
                <>
                  <DateField id={ids.date} date={checklist.date} onChange={(date) => dispatch({ type: 'meta', patch: { date } })} />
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
                  <div className="field mddetails__church-field">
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
                </>
              )}
            </div>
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
              // Every song at once, from the top of the page; only worth it with two or more.
              collapseAll={i === 0 && songs.length > 1 ? anyOpen : undefined}
              onLeave={() => {
                // Out of set i: the next set's name, else "Add a set".
                const next = editorRef.current?.querySelectorAll('.mdset')[i + 1]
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
              size="sm"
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

        {/* The cloth: the green cover the page sits in, where the work leaves it. */}
        <aside
          className="md__preview on-cloth"
          aria-label={showSheet ? 'Chord sheet' : 'Preview and export'}
          {...viewPanel('preview')}
        >
          <div className="md__pane" ref={exportRef}>
            {paneTabs && (
              <div className="md__panetabs">
                <TabList<Pane>
                  id={ids.pane}
                  label="Preview pane"
                  value={paneValue}
                  onChange={setPane}
                  tabs={[
                    { value: 'checklist', label: 'Checklist' },
                    { value: 'sheet', label: sheets.length > 1 ? `Chord sheets (${sheets.length})` : 'Chord sheet' },
                  ]}
                />
              </div>
            )}
            <div {...panePanel('checklist')} hidden={showSheet}>
              <ExportPanel
                checklist={checklist}
                titled={!paneTabs}
                visible={(wide || view === 'preview') && !showSheet}
              />
            </div>
            {paneTabs && (
              <div {...panePanel('sheet')} hidden={!showSheet}>
                {showSheet && (
                  <SheetPanel
                    checklist={checklist}
                    dispatch={dispatch}
                    songId={sheetSong}
                    onSongChange={setSheetSong}
                    active={activeSection}
                    onActive={sheetLink.setActive}
                    visible={wide || view === 'preview'}
                  />
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
    </SheetContext.Provider>
  )
}

/** The editor's keys, under the file bar when asked for. */
function ChecklistKeys() {
  const shift = isMac ? '⇧' : 'Shift'
  const alt = isMac ? '⌥' : 'Alt'
  return (
    <KeyHints
      rows={[
        {
          id: 'mdkeys-writing',
          label: 'Writing',
          items: [
            <>
              <K>Enter</K> next or new part
            </>,
            <>
              <K>Enter</K>
              <K>Enter</K> next song
            </>,
            <>
              <K>{shift}</K>
              <K>Enter</K> line break
            </>,
            <>
              <K>↑</K>
              <K>↓</K> fields
            </>,
          ],
        },
        {
          id: 'mdkeys-blocks',
          label: 'Blocks',
          items: [
            <>
              <K>Esc</K> select
            </>,
            <>
              <K>↑</K>
              <K>↓</K> previous, next
            </>,
            <>
              <K>Enter</K> go in
            </>,
            <>
              <K>Delete</K> remove
            </>,
            <>
              <K>{alt}</K>
              <K>↑</K>
              <K>↓</K> move
            </>,
            <>
              <K>←</K>
              <K>→</K> collapse, expand
            </>,
            <>
              <K>{shift}</K>
              <K>←</K>
              <K>→</K> all songs
            </>,
          ],
        },
      ]}
    />
  )
}
