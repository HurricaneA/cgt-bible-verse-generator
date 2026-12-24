import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { IconChevronRight, IconColumns3, IconCopy, IconFolderOpen, IconMusic, IconPlus } from '@tabler/icons-react'
import { Button, IconButton } from '../../ui/Button'
import { TabList } from '../../ui/Tabs'
import { useDismissToast, useToast } from '../../ui/Toast'
import { announce } from '../../ui/announce'
import { blockKeyDown } from '../../ui/blockNav'
import { fieldNavKeyDown } from '../../ui/fieldNav'
import { isMac } from '../../ui/platform'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useFileLink, canWriteFiles } from '../../hooks/useFileLink'
import { openErrors, useDocFile } from '../../hooks/useDocFile'
import { useRunsheet } from '../../hooks/useRunsheet'
import { loadChecklist } from '../../hooks/useChecklist'
import DocBar from '../doc/DocBar'
import DateField from '../doc/DateField'
import { K, KeyHints, useKeysOpen } from '../doc/KeyHints'
import { longDate, type Checklist } from '../../lib/checklist'
import { checklistCodec } from '../../lib/checklist-file'
import { DOC_OPEN_ACCEPT, DocFileError, openDocFile } from '../../lib/doc-file'
import {
  anchorRow,
  copyRunsheet,
  isItem,
  missingSongs,
  newItem,
  newSection,
  sectionOf,
  songRows,
  songsFromChecklist,
  type RowPlace,
  type RunItem,
  type RunRow,
  type RunSection,
  type Runsheet,
  type RunsheetAction,
} from '../../lib/runsheet'
import { listDrafts, loadDraft, rememberService, saveDraft, setCurrent } from '../../lib/runsheet-drafts'
import { runsheetCodec } from '../../lib/runsheet-file'
import { computeTimes, deltaMinutes, formatRange, formatTime, parseTime, wrap, type SheetTimes } from '../../lib/runsheet-time'
import ColorTray from './ColorTray'
import ColumnTray from './ColumnTray'
import DuplicateTray from './DuplicateTray'
import RunsheetExport from './RunsheetExport'
import RunsheetSetup from './RunsheetSetup'
import SectionBlock from './SectionBlock'
import { SheetColorsProvider, SheetRoot } from './SheetColors'
import { FieldError, TIME_ERROR, TimeCombo } from './fields'
import { SheetContext, type RowField, type Sheet } from './sheetContext'
import {
  anchorMessage,
  apply,
  dayMonth,
  deltaLabel,
  lengthMessage,
  movedRows,
  plural,
  removeMessage,
  rowName,
  shiftMessage,
} from './words'

type View = 'edit' | 'preview'
type Tray = 'columns' | 'duplicate' | 'colors' | null

/** How long the "+2 min" marks stay, unless another edit clears them first. */
const MARKS_MS = 10_000
/** ↑/↓ on a length settle this long before the toast says what moved. */
const STEP_SETTLE_MS = 900

const REM = 16
/** The table stacks under this width, or when a team column would be narrower than 6rem. */
const TABLE_MIN = 60 * REM
const COLUMN_MIN = 6 * REM

interface Moves {
  doc: Runsheet | null
  times: SheetTimes | null
  /** What a run of edits in one group (a length stepped with ↑/↓) is measured from. */
  base: { doc: Runsheet; times: SheetTimes } | null
  group: string | null
  deltas: Map<string, number>
  nonce: number
  /** How far the end moved, for "Runs … (+2 min)". */
  end: number
  /** The service time before a typed time moved the whole sheet. */
  was: number | null
}

/** The rows grouped under their sections; rows before the first section form a group with none. */
function groups(rs: Runsheet): { section: RunSection | null; rows: RunItem[] }[] {
  const out: { section: RunSection | null; rows: RunItem[] }[] = []
  for (const row of rs.rows) {
    if (row.kind === 'section') out.push({ section: row, rows: [] })
    else {
      if (!out.length) out.push({ section: null, rows: [] })
      out[out.length - 1].rows.push(row)
    }
  }
  return out
}

/** moveRow steps that turn the sheet's order into `order` (the same ids, rearranged). */
function reorder(rows: RunRow[], order: string[]): RunsheetAction[] {
  const now = rows.map((r) => r.id)
  const actions: RunsheetAction[] = []
  order.forEach((id, to) => {
    const from = now.indexOf(id)
    if (from === to) return
    now.splice(from, 1)
    now.splice(to, 0, id)
    actions.push({ type: 'moveRow', id, to })
  })
  return actions
}

export default function RunsheetPage() {
  return (
    <SheetColorsProvider>
      <Page />
    </SheetColorsProvider>
  )
}

function Page() {
  const { runsheet, dispatch: edit, open, undo, redo, group, template, saveTemplate, latest } = useRunsheet()
  const file = useFileLink(runsheet, runsheetCodec)
  const toast = useToast()
  const dismissToast = useDismissToast()
  const [setupOpen, setSetupOpen] = useState(false)
  const [view, setView] = useState<View>('edit')
  const [tray, setTray] = useState<Tray>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [drafts, setDrafts] = useState(listDrafts)
  const [stacked, setStacked] = useState(() => window.innerWidth < TABLE_MIN)
  const keyboard = useMediaQuery('(hover: hover) and (pointer: fine)')
  const wide = useMediaQuery('(min-width: 64rem)')
  const [keysOpen, setKeysOpen] = useKeysOpen('tamil-bible-runsheet-keys-open')
  const ids = {
    keys: useId(),
    view: useId(),
    details: useId(),
    date: useId(),
    service: useId(),
    serviceErr: useId(),
    title: useId(),
    church: useId(),
    columns: useId(),
    dup: useId(),
    colors: useId(),
  }
  const rootRef = useRef<HTMLDivElement>(null)
  const docbarRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const addSectionRef = useRef<HTMLButtonElement>(null)
  const columnsBtnRef = useRef<HTMLButtonElement>(null)
  const dupBtnRef = useRef<HTMLButtonElement>(null)
  const colorsBtnRef = useRef<HTMLButtonElement>(null)
  /** The button that opens each tray, and takes focus back when it closes. */
  const openers = { columns: columnsBtnRef, duplicate: dupBtnRef, colors: colorsBtnRef }
  const checklistInput = useRef<HTMLInputElement>(null)
  /** A field to focus once it's on the page: a row just added, or one that moved sections. */
  const pendingFocus = useRef<{ rowId: string; selector: string; sel?: [number, number] } | null>(null)
  /** Duplicate made a runsheet that wants its own file (Save as) once it's in the editor. */
  const pendingSaveAs = useRef<string | null>(null)
  const lengthBurst = useRef<{ id: string; from: Runsheet; timer: ReturnType<typeof setTimeout> } | null>(null)
  /** Numbers each run of ↑/↓ on a length, so one run is one step of Undo. */
  const burstSeq = useRef(0)
  /**
   * The toast that says what the last edit did. Its Undo is ⌘Z, so it stands
   * for that one step of history: `doc` is the runsheet the edit made (null
   * until it lands), and the toast goes as soon as the runsheet is anything
   * else (undone, redone over, or edited again). `focus` is where focus goes
   * after its Undo: the row or section it was about, tried in order.
   */
  const undoToast = useRef<{ id: number; doc: Runsheet | null; focus: string[] } | null>(null)

  /**
   * A file's runsheet for a service already on this device takes that
   * service's draft, rather than starting a second one beside it.
   */
  function sameSlot(opened: Runsheet): Runsheet {
    const cur = latest()
    if (cur && cur.date === opened.date && cur.service === opened.service) return { ...opened, id: cur.id }
    const draft = listDrafts().find((d) => d.date === opened.date && d.service === opened.service)
    return draft ? { ...opened, id: draft.id } : opened
  }

  const docFile = useDocFile({
    doc: runsheet,
    codec: runsheetCodec,
    file,
    replace: (opened) => open(sameSlot(opened)),
    onOpened: () => {
      setSetupOpen(false)
      setTray(null)
      setView('edit')
      window.scrollTo({ top: 0 })
    },
  })
  const { pickAndOpen, opening, input } = docFile

  const times = useMemo(() => (runsheet ? computeTimes(runsheet) : null), [runsheet])

  // The "+2 min" marks: how far each row moved in the last edit (or the last
  // run of ↑/↓ on one length), worked out as the runsheet changes.
  const [moves, setMoves] = useState<Moves>(() => ({
    doc: runsheet,
    times,
    base: null,
    group: null,
    deltas: new Map(),
    nonce: 0,
    end: 0,
    was: null,
  }))
  if (moves.doc !== runsheet) {
    const prev = moves.doc && moves.times ? { doc: moves.doc, times: moves.times } : null
    if (runsheet && times && prev && prev.doc.id === runsheet.id) {
      // Edits in one group (a length stepped with ↑/↓) count from where the group began.
      const base = group && group === moves.group && moves.base ? moves.base : prev
      const { deltas, shift } = movedRows(base.times, runsheet, times)
      setMoves({
        doc: runsheet,
        times,
        base,
        group,
        deltas,
        nonce: moves.nonce + (deltas.size ? 1 : 0),
        end: deltas.size ? deltaMinutes(wrap(base.times.last), wrap(times.last)) : 0,
        // Only a new service time says "(was 6:00am)"; a new anchor keeps the time.
        was: shift && base.doc.service !== runsheet.service ? base.doc.service : null,
      })
    } else {
      setMoves({ doc: runsheet, times, base: null, group: null, deltas: new Map(), nonce: moves.nonce, end: 0, was: null })
    }
  }
  const marked = moves.deltas.size > 0 || moves.was !== null
  useEffect(() => {
    if (!marked) return
    const t = setTimeout(() => setMoves((m) => ({ ...m, deltas: new Map(), end: 0, was: null })), MARKS_MS)
    return () => clearTimeout(t)
  }, [marked, moves.nonce, moves.was])

  // Stacked or table: by the sheet's width and how many team columns share it.
  const columnCount = runsheet?.columns.length ?? 0
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      const pad = w >= 64 * REM ? 2 * 2 * REM : 2 * REM
      const inner = Math.min(w, 85 * REM) - pad
      const free = inner - 7.5 * REM - 2.25 * REM - (columnCount + 2) * REM
      const col = columnCount ? free / (2.6 + columnCount) : Infinity
      setStacked(w < TABLE_MIN || col < COLUMN_MIN)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [columnCount, setupOpen, runsheet === null])

  // The sticky column heads sit under the file bar, however tall it wraps.
  useLayoutEffect(() => {
    const bar = docbarRef.current
    const root = rootRef.current
    if (!bar || !root) return
    const ro = new ResizeObserver(() => root.style.setProperty('--rs-docbar-h', `${bar.offsetHeight}px`))
    ro.observe(bar)
    return () => ro.disconnect()
  }, [setupOpen, runsheet === null])

  /** Focuses a field once it exists: now, after the next render, or the frame after. */
  function tryFocus(): boolean {
    const p = pendingFocus.current
    if (!p) return true
    const row = sheetRef.current?.querySelector(`[data-row-id="${p.rowId}"]`)
    const el = row?.querySelector<HTMLElement>(p.selector)
    if (!el) return false
    pendingFocus.current = null
    el.focus({ preventScroll: true })
    if ((el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) && el.type !== 'date') {
      const [a, b] = p.sel ?? [el.value.length, el.value.length]
      try {
        el.setSelectionRange(a, b)
      } catch {
        /* not a text field */
      }
    }
    el.scrollIntoView({ block: 'nearest' })
    return true
  }
  useLayoutEffect(() => {
    tryFocus()
  })

  const selectorFor = (field: RowField) =>
    field === 'row'
      ? '.rs__row'
      : field === 'key'
        ? '.rs__key input'
        : field === 'len'
          ? '.rs__len'
          : field === 'time'
            ? '.rs__time-input'
            : `[data-field="${field}"]`

  function focusRow(rowId: string, field: RowField) {
    pendingFocus.current = { rowId, selector: selectorFor(field) }
    if (!tryFocus()) requestAnimationFrame(() => tryFocus())
  }

  /** Whatever has focus in a row comes back to it after the row moves (it may move to another section). */
  function keepFocus(rowId: string) {
    const a = document.activeElement as HTMLElement | null
    const row = a?.closest<HTMLElement>('[data-row-id]')
    if (!a || row?.dataset.rowId !== rowId) return
    const field = a.dataset.field
    const selector = field
      ? `[data-field="${field}"]`
      : a.closest('.rs__key')
        ? '.rs__key input'
        : a.classList.contains('rs__len')
          ? '.rs__len'
          : a.classList.contains('rs__time-input')
            ? '.rs__time-input'
            : a.closest('.rs__tools')
              ? '.rs__tools .btn'
              : '.rs__row'
    const sel: [number, number] | undefined =
      (a instanceof HTMLTextAreaElement || a instanceof HTMLInputElement) && a.selectionStart !== null
        ? [a.selectionStart, a.selectionEnd ?? a.selectionStart]
        : undefined
    pendingFocus.current = { rowId, selector, sel }
  }

  /** Where focus goes on the sheet when Undo brings a row or section back. */
  const rowTarget = (id: string) => [`[data-row-id="${id}"] > .rs__row`, `[data-section-id="${id}"]`]

  /**
   * Says what an edit did, with Undo. The edit is the last step of history,
   * so Undo is history's own (as ⌘Z): what the toast says and what Undo
   * does can't drift apart. `doc` is the runsheet the edit made, when it's
   * already on the page; otherwise the next one is.
   */
  function toastEdit(message: string, focus: string[], tone: 'info' | 'success' = 'info', doc: Runsheet | null = null) {
    if (undoToast.current) dismissToast(undoToast.current.id)
    const id: number = toast(tone, message, { action: { label: 'Undo', onClick: () => undoFromToast(id) } })
    undoToast.current = { id, doc, focus }
  }

  function undoFromToast(id: number) {
    const t = undoToast.current
    if (!t || t.id !== id) return
    undoToast.current = null
    undo()
    // The button goes with the toast: focus comes back to the sheet, on what
    // was undone, rather than falling to the page.
    requestAnimationFrame(() => {
      const root = rootRef.current
      const el =
        t.focus.map((sel) => root?.querySelector<HTMLElement>(sel)).find(Boolean) ??
        sheetRef.current?.querySelector<HTMLElement>('.rs__row')
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'nearest' })
    })
  }

  // The toast goes once the runsheet isn't the one its edit made.
  useEffect(() => {
    const t = undoToast.current
    if (!t || !runsheet) return
    if (!t.doc) t.doc = runsheet
    else if (t.doc !== runsheet) {
      dismissToast(t.id)
      undoToast.current = null
    }
  }, [runsheet, dismissToast])

  /* ---- edits that move times, with what they did said once ------------------ */

  function showLengthToast() {
    const b = lengthBurst.current
    if (!b) return
    lengthBurst.current = null
    clearTimeout(b.timer)
    const after = latest()
    if (!after || after.id !== b.from.id) return
    const old = b.from.rows.find((r): r is RunItem => r.id === b.id && isItem(r))
    if (!old) return
    toastEdit(lengthMessage(b.from, after, b.id), rowTarget(b.id), 'info', after)
  }

  function setLength(row: RunItem, minutes: number, via: 'step' | 'typed') {
    const before = latest()
    if (!before) return
    if (lengthBurst.current && lengthBurst.current.id !== row.id) showLengthToast()
    if (!lengthBurst.current) {
      lengthBurst.current = { id: row.id, from: before, timer: setTimeout(() => {}, 0) }
      burstSeq.current++
    }
    // One run of ↑/↓ is one step of Undo, and no more: its toast's Undo is that step.
    edit({ type: 'updateRow', id: row.id, patch: { minutes } }, `len:${row.id}:${burstSeq.current}`)
    const b = lengthBurst.current
    clearTimeout(b.timer)
    b.timer = setTimeout(showLengthToast, via === 'typed' ? 0 : STEP_SETTLE_MS)
  }

  function setTimeAt(row: RunItem, minutes: number) {
    const before = latest()
    if (!before) return
    const action: RunsheetAction = { type: 'setTimeAt', id: row.id, minutes }
    const after = apply(before, [action])
    if (after.service === before.service) return
    edit(action)
    toastEdit(shiftMessage(before, after), rowTarget(row.id))
  }

  function setService(minutes: number) {
    const before = latest()
    if (!before || before.service === minutes) return
    const after = apply(before, [{ type: 'setService', minutes }])
    edit({ type: 'setService', minutes })
    const anchor = anchorRow(before)
    toastEdit(shiftMessage(before, after), anchor ? rowTarget(anchor.id) : [])
  }

  function setAnchor(row: RunItem) {
    const before = latest()
    if (!before) return
    const was = anchorRow(before)
    if (was?.id === row.id) {
      announce(`The service already starts at ${rowName(row)}.`)
      return
    }
    const after = apply(before, [{ type: 'setAnchor', id: row.id }])
    edit({ type: 'setAnchor', id: row.id })
    if (was) toastEdit(anchorMessage(after), rowTarget(row.id))
    else toast('info', anchorMessage(after))
  }

  function remove(id: string) {
    const before = latest()
    if (!before) return
    const i = before.rows.findIndex((r) => r.id === id)
    if (i < 0) return
    const removed: RunRow[] = [before.rows[i]]
    if (before.rows[i].kind === 'section') {
      for (let j = i + 1; j < before.rows.length && before.rows[j].kind === 'item'; j++) removed.push(before.rows[j])
    }
    const actions = removed.map((r): RunsheetAction => ({ type: 'removeRow', id: r.id }))
    const after = apply(before, actions)
    edit(actions)
    toastEdit(removeMessage(before, after, removed), rowTarget(removed[0].id))
  }

  function moveRow(id: string, by: -1 | 1) {
    const before = latest()
    if (!before) return
    const i = before.rows.findIndex((r) => r.id === id)
    const row = before.rows[i]
    if (!row || !isItem(row)) return
    const j = i + by
    // An item can't go above the first section's heading, or past the end.
    if (j < 0 || j >= before.rows.length || (j === 0 && before.rows[0].kind === 'section')) {
      announce(`${rowName(row)} is already ${by < 0 ? 'first' : 'last'}.`)
      return
    }
    keepFocus(id)
    const after = apply(before, [{ type: 'moveRow', id, by }])
    edit({ type: 'moveRow', id, by })
    const from = sectionOf(before, id)
    const to = sectionOf(after, id)
    const start = computeTimes(after).rows.get(id)?.start ?? after.service
    announce(
      `${rowName(row)} moved ${by < 0 ? 'up' : 'down'}${to && to.id !== from?.id ? ` into ${rowName(to)}` : ''}. It starts ${formatTime(start)}.`,
    )
  }

  function moveSection(id: string, by: -1 | 1) {
    const before = latest()
    if (!before) return
    const g = groups(before)
    const k = g.findIndex((x) => x.section?.id === id)
    const to = k + by
    if (k < 0 || to < 0 || to >= g.length || !g[to].section) {
      announce(`The ${rowName(before.rows.find((r) => r.id === id)!)} section is already ${by < 0 ? 'first' : 'last'}.`)
      return
    }
    const moved = g.slice()
    ;[moved[k], moved[to]] = [moved[to], moved[k]]
    const order = moved.flatMap((x) => [...(x.section ? [x.section.id] : []), ...x.rows.map((r) => r.id)])
    edit(reorder(before.rows, order))
    requestAnimationFrame(() => {
      const el = sheetRef.current?.querySelector<HTMLElement>(`[data-section-id="${id}"]`)
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'nearest' })
    })
    announce(`The ${rowName(g[k].section!)} section moved ${by < 0 ? 'up' : 'down'}.`)
  }

  function addRow(at: RowPlace, fields: Partial<RunItem> = {}): string {
    const row = newItem(fields)
    edit({ type: 'addRow', row, at })
    pendingFocus.current = { rowId: row.id, selector: '[data-field="title"]' }
    return row.id
  }

  function addSection(at?: RowPlace) {
    const before = latest()
    if (!before) return
    const section = newSection('')
    const actions: RunsheetAction[] = [{ type: 'addRow', row: section, at }]
    // Put above a row, the section already has rows: that one and the ones
    // after it. Anywhere else it starts with an empty one. Neither moves a
    // time: a section takes none, and a new row has no length yet.
    const rows = apply(before, actions).rows
    const next = rows[rows.indexOf(section) + 1]
    if (!next || !isItem(next)) actions.push({ type: 'addRow', row: newItem(), at: { after: section.id } })
    edit(actions)
    requestAnimationFrame(() => {
      const name = sheetRef.current?.querySelector<HTMLInputElement>(`[data-section-id="${section.id}"] .mdset__title`)
      name?.focus({ preventScroll: true })
      name?.scrollIntoView({ block: 'nearest' })
    })
  }

  function leaveSection(sectionId: string | null) {
    const rs = latest()
    if (!rs) return
    const i = sectionId ? rs.rows.findIndex((r) => r.id === sectionId) : -1
    const next = rs.rows.find((r, j) => j > i && r.kind === 'section')
    requestAnimationFrame(() => {
      const title = next
        ? sheetRef.current?.querySelector<HTMLInputElement>(`[data-section-id="${next.id}"] .mdset__title`)
        : null
      if (title) {
        title.focus()
        title.select()
      } else addSectionRef.current?.focus()
    })
  }

  /* ---- songs from the MD checklist --------------------------------------------- */

  const [deviceChecklist, setDeviceChecklist] = useState<Checklist | null>(loadChecklist)
  // Only the checklist's songs that aren't on the runsheet yet, so the button
  // never offers to add the same songs twice.
  const deviceSongs = deviceChecklist && runsheet ? missingSongs(runsheet, songsFromChecklist(deviceChecklist)) : []
  const deviceAll = deviceChecklist ? songsFromChecklist(deviceChecklist).length : 0

  function addSongsFrom(c: Checklist) {
    const before = latest()
    if (!before) return
    const all = songsFromChecklist(c)
    const songs = missingSongs(before, all)
    const from = `the MD checklist for ${dayMonth(c.date)}`
    if (!all.length) {
      toast('info', `The MD checklist for ${dayMonth(c.date)} has no songs yet.`)
      return
    }
    if (!songs.length) {
      toast('info', `${all.length === 1 ? 'The song' : `All ${all.length} songs`} from ${from} ${all.length === 1 ? 'is' : 'are'} already on the runsheet.`)
      return
    }
    edit({ type: 'addSongs', rows: songRows(songs) })
    const skipped = all.length - songs.length
    // The reducer puts them in a section called Worship when there is one.
    const worship = before.rows.some((r) => r.kind === 'section' && r.title.trim().toLowerCase() === 'worship')
    toastEdit(
      `Added ${plural(songs.length, 'song')} from ${from}${worship ? ' to Worship' : ''}.${skipped ? ` ${plural(skipped, 'other')} ${skipped === 1 ? 'was' : 'were'} already on it.` : ''}`,
      ['.rs__addsongs'],
      'success',
    )
  }

  async function openChecklistFile(f: File) {
    try {
      const found = await openDocFile(f, [checklistCodec, runsheetCodec])
      if (found.codec !== checklistCodec) throw new DocFileError('other-tool', 'checklist', found.codec.words)
      addSongsFrom(found.doc as Checklist)
    } catch (e) {
      const failed = e instanceof DocFileError ? e : null
      toast(
        'error',
        failed?.reason === 'other-tool'
          ? 'That’s a runsheet, not the MD’s checklist. Open the checklist’s .md, PDF or image.'
          : openErrors(checklistCodec.words)[failed?.reason ?? 'damaged'],
      )
    }
  }

  /* ---- switching runsheet: New, a draft, Duplicate ---------------------------- */

  /** Puts another runsheet in the editor; its own file link starts empty. */
  async function switchTo(next: Runsheet) {
    await file.flush()
    const before = file.snapshot()
    if (latest()?.id !== next.id) file.unlink()
    open(next)
    return before
  }

  async function onCreate(made: Runsheet, church: string) {
    const previous = latest()
    const existing = listDrafts().find((d) => d.date === made.date && d.service === made.service)
    const replaced = existing ? loadDraft(existing.id) : null
    const rs = existing ? { ...made, id: existing.id } : made
    const before = await switchTo(rs)
    // A runsheet in place of another of that service: never a second one beside it.
    if (previous?.id === rs.id) file.unlink()
    saveTemplate({ ...rememberService(template, rs.service), church })
    setSetupOpen(false)
    setView('edit')
    setDetailsOpen(false)
    window.scrollTo({ top: 0 })
    const label = `the ${formatTime(rs.service)} runsheet for ${dayMonth(rs.date)}`
    toast(
      'success',
      replaced ? `Started ${label} again. The one that was on this device is replaced.` : `Started ${label}.`,
      previous || replaced
        ? {
            action: {
              label: 'Undo',
              onClick: () => {
                if (replaced) saveDraft(replaced)
                const back = previous ? (loadDraft(previous.id) ?? previous) : replaced
                if (back) open(back)
                else setCurrent(null)
                file.restore(before)
              },
            },
          }
        : undefined,
    )
    // The first row's title takes the caret.
    const first = rs.rows.find(isItem)
    if (first) pendingFocus.current = { rowId: first.id, selector: '[data-field="title"]' }
  }

  async function openDraft(id: string) {
    const d = loadDraft(id)
    setSetupOpen(false)
    setView('edit')
    window.scrollTo({ top: 0 })
    if (!d || d.id === latest()?.id) return
    await switchTo(d)
    announce(`Opened the ${formatTime(d.service)} runsheet for ${dayMonth(d.date)}.`)
  }

  async function duplicate(service: number, clearPeople: boolean) {
    const cur = latest()
    if (!cur) return
    const existing = listDrafts().find((d) => d.date === cur.date && d.service === service && d.id !== cur.id)
    const copy = { ...copyRunsheet(cur, { service, clearPeople }), ...(existing ? { id: existing.id } : {}) }
    setTray(null)
    const before = await switchTo(copy)
    saveTemplate(rememberService(rememberService(template, cur.service), service))
    window.scrollTo({ top: 0 })
    const back = formatTime(cur.service)
    toast('success', `Made the ${formatTime(service)} runsheet. The ${back} runsheet is still on this device.`, {
      action: {
        label: `Back to ${back}`,
        onClick: async () => {
          await file.flush()
          open(loadDraft(cur.id) ?? cur)
          file.restore(before)
        },
      },
    })
    // Where files can be written, the new runsheet gets a file of its own straight away.
    if (canWriteFiles) pendingSaveAs.current = copy.id
  }

  useEffect(() => {
    if (!pendingSaveAs.current || runsheet?.id !== pendingSaveAs.current) return
    pendingSaveAs.current = null
    docFile.onSave(true)
  })

  /* ---- keys ------------------------------------------------------------------- */

  // ⌘Z / ⇧⌘Z (Ctrl+Y) undo and redo every edit on the sheet. A tray's own
  // fields (Duplicate's time, a column's name) keep the browser's text undo,
  // and the colours aren't the sheet's edits: from their tray it does nothing.
  const history = useRef({ undo, redo, active: false })
  history.current = { undo, redo, active: !!runsheet && !setupOpen }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!history.current.active || !(e.metaKey || e.ctrlKey) || e.altKey || e.isComposing) return
      const t = e.target as HTMLElement | null
      if (t?.closest('.tray') && t.matches('input, textarea, [contenteditable="true"]')) return
      if (t?.closest('.rs__colortray')) return
      const k = e.key.toLowerCase()
      if (k === 'z') {
        e.preventDefault()
        if (e.shiftKey) history.current.redo()
        else history.current.undo()
      } else if (k === 'y' && !e.shiftKey && !isMac) {
        e.preventDefault()
        history.current.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Esc on the button that opened a tray closes it too (inside, the tray's own
  // Esc does). Anywhere else Esc keeps its meaning, such as selecting a row.
  useEffect(() => {
    if (!tray) return
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const opener = openers[tray!].current
      if (document.activeElement !== opener && document.activeElement !== document.body) return
      e.preventDefault()
      setTray(null)
      opener?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tray])

  // A length's toast still waiting when the page goes: say nothing, drop it.
  useEffect(() => () => clearTimeout(lengthBurst.current?.timer), [])

  /* ---- the page ----------------------------------------------------------------- */

  if (!runsheet || setupOpen || !times) {
    return (
      <>
        <RunsheetSetup
          template={template}
          current={runsheet}
          drafts={drafts}
          onCreate={onCreate}
          onCancel={() => {
            setSetupOpen(false)
            window.scrollTo({ top: 0 })
          }}
          onOpen={pickAndOpen}
          opening={opening}
          onOpenDraft={openDraft}
        />
        {input}
      </>
    )
  }

  const rs = runsheet
  const anchor = anchorRow(rs)

  function openTray(t: Exclude<Tray, null>) {
    if (t === 'duplicate') setDrafts(listDrafts())
    setTray((now) => (now === t ? null : t))
  }
  function closeTray() {
    const opener = tray && openers[tray]
    setTray(null)
    requestAnimationFrame(() => opener?.current?.focus())
  }

  function onExport() {
    setView('preview')
    setTray(null)
    window.scrollTo({ top: 0 })
    setTimeout(() => {
      const actions = rootRef.current?.querySelector<HTMLElement>('.mdpreview__actions')
      const first = actions?.querySelector<HTMLButtonElement>('.btn')
      if (!actions || !first) return
      first.focus({ preventScroll: true })
      actions.dataset.attention = ''
      setTimeout(() => delete actions.dataset.attention, 1200)
    })
  }

  const sheet: Sheet = {
    rs,
    times,
    anchorId: anchor?.id ?? null,
    deltas: moves.doc === rs ? moves.deltas : new Map(),
    deltaNonce: moves.nonce,
    stacked,
    edit,
    setLength,
    setTimeAt,
    setAnchor,
    remove,
    moveRow,
    moveSection,
    addRow,
    addSection,
    focus: focusRow,
    leaveSection,
  }

  const docBar = (
    <DocBar
      {...docFile.docBarProps}
      title={`${longDate(rs.date)} · ${formatTime(rs.service)}`}
      subtitle={rs.title}
      newHint="Start a runsheet for another service or Sunday"
      openHint="Open a runsheet"
      exportHint="PDF or image for the teams"
      menuExtra={[
        {
          label: 'Duplicate for another service…',
          icon: <IconCopy size={16} />,
          onSelect: () => openTray('duplicate'),
        },
      ]}
      onNew={() => {
        setDrafts(listDrafts())
        setSetupOpen(true)
        setTray(null)
        window.scrollTo({ top: 0 })
      }}
      onExport={onExport}
      shortcuts={
        wide && keyboard
          ? { open: keysOpen, panelId: ids.keys, onToggle: () => setKeysOpen(!keysOpen) }
          : undefined
      }
    />
  )

  const sections = groups(rs)
  const sectionCount = sections.filter((g) => g.section).length
  const columnsTray = tray === 'columns' && (
    <ColumnTray
      id={ids.columns}
      rs={rs}
      template={template}
      edit={edit}
      saveTemplate={saveTemplate}
      toastEdit={toastEdit}
      onClose={closeTray}
    />
  )
  const columnsButton = (
    <IconButton
      ref={columnsBtnRef}
      label="Edit columns"
      aria-expanded={tray === 'columns'}
      aria-controls={tray === 'columns' ? ids.columns : undefined}
      onClick={() => openTray('columns')}
    >
      <IconColumns3 size={16} aria-hidden="true" />
    </IconButton>
  )

  return (
    <SheetRoot
      className="md rs"
      ref={rootRef}
      data-view={view}
      data-layout={stacked ? 'stack' : 'table'}
      style={{ '--rs-cols': Math.max(1, rs.columns.length) } as CSSProperties}
    >
      {input}
      <div className="rs__docbar" ref={docbarRef}>
        <div className="rs__w">{docBar}</div>
        {wide && keyboard && (
          <div className="rs__w">
            <div className="mdkeys-region rs__keys" id={ids.keys} hidden={!keysOpen}>
              {keysOpen && <RunsheetKeys />}
            </div>
          </div>
        )}
      </div>

      <div className="rs__w rs__bar">
        <div className="md__switch">
          <TabList<View>
            id={ids.view}
            label="Show"
            value={view}
            onChange={(v) => {
              setView(v)
              setTray(null)
            }}
            tabs={[
              { value: 'edit', label: 'Edit' },
              { value: 'preview', label: 'Preview & export' },
            ]}
          />
        </div>
        <p className="rs__summary">
          <span>
            Service starts <b>{formatTime(rs.service)}</b>
            {moves.was !== null && moves.doc === rs && <span className="rs__was"> (was {formatTime(moves.was)})</span>}
          </span>
          <span>
            Runs {formatRange(times.first, times.last)}
            {moves.end !== 0 && moves.doc === rs && <span className="rs__was"> ({deltaLabel(moves.end)})</span>}
          </span>
          {rs.church.trim() && <span>{rs.church.trim()}</span>}
          <span className="rs__summary-tools">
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
            <button
              ref={colorsBtnRef}
              type="button"
              className="mddetails__toggle rs__colorsbtn"
              aria-expanded={tray === 'colors'}
              aria-controls={tray === 'colors' ? ids.colors : undefined}
              onClick={() => openTray('colors')}
            >
              Colours
            </button>
            <button
              ref={dupBtnRef}
              type="button"
              className="mddetails__toggle"
              aria-expanded={tray === 'duplicate'}
              aria-controls={tray === 'duplicate' ? ids.dup : undefined}
              onClick={() => openTray('duplicate')}
            >
              Duplicate for another service…
            </button>
          </span>
        </p>
        {tray === 'duplicate' && (
          <DuplicateTray
            id={ids.dup}
            rs={rs}
            template={template}
            drafts={drafts}
            canWriteFiles={canWriteFiles}
            linked={!!file.name}
            onMake={duplicate}
            onClose={closeTray}
          />
        )}
        {tray === 'colors' && <ColorTray id={ids.colors} onClose={closeTray} />}
      </div>

      <div className="rs__w rs__details" id={ids.details} hidden={!detailsOpen}>
        {detailsOpen && (
          <Details
            ids={ids}
            rs={rs}
            services={template.services}
            onDate={(date) => edit({ type: 'meta', patch: { date } }, 'meta:date')}
            onService={setService}
            onTitle={(title) => edit({ type: 'meta', patch: { title } }, 'meta:title')}
            onChurch={(church) => {
              edit({ type: 'meta', patch: { church } }, 'meta:church')
              saveTemplate({ ...template, church: church.trim() })
            }}
          />
        )}
      </div>

      {view === 'edit' ? (
        <>
          {!stacked && (
            <div className="rs__colhead">
              <div className="rs__w">
                <div className="rs__head">
                  <span className="rs__colname rs__colname--time" aria-hidden="true">
                    Time
                  </span>
                  <div className="rs__detailhead" aria-hidden="true">
                    <span className="rs__colname">Detail</span>
                    <span className="rs__colname rs__colname--key">Key</span>
                  </div>
                  {rs.columns.map((col, i) => (
                    <div key={col.id} className="rs__cell">
                      <input
                        className="rs__colname-input"
                        aria-label={`Column ${i + 1} name`}
                        placeholder={`Column ${i + 1}`}
                        value={col.name}
                        onChange={(e) =>
                          edit({ type: 'renameColumn', id: col.id, name: e.target.value }, `col:${col.id}`)
                        }
                      />
                    </div>
                  ))}
                  <div className="rs__tools">
                    {columnsButton}
                    {columnsTray}
                  </div>
                </div>
              </div>
            </div>
          )}

          <SheetContext.Provider value={sheet}>
            <div
              className="rs__sheet"
              ref={sheetRef}
              data-nav-scope
              onKeyDown={(e) => {
                blockKeyDown(e)
                fieldNavKeyDown(e)
              }}
            >
              <div className="rs__w">
                {sections.map((g, i) => (
                  <SectionBlock
                    key={g.section?.id ?? 'lead'}
                    section={g.section}
                    rows={g.rows}
                    index={g.section ? sections.slice(0, i).filter((x) => x.section).length : 0}
                    sections={sectionCount}
                  />
                ))}

                <div className="rs__foot">
                  <Button
                    ref={addSectionRef}
                    data-block-nav
                    variant="secondary"
                    size="sm"
                    leftSection={<IconPlus size={16} aria-hidden="true" />}
                    onClick={() => addSection()}
                  >
                    Add a section
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="addbtn rs__addsongs"
                    leftSection={
                      deviceSongs.length ? (
                        <IconMusic size={16} aria-hidden="true" />
                      ) : (
                        <IconFolderOpen size={16} aria-hidden="true" />
                      )
                    }
                    onClick={() => {
                      const c = loadChecklist()
                      setDeviceChecklist(c)
                      if (c && missingSongs(rs, songsFromChecklist(c)).length) addSongsFrom(c)
                      else checklistInput.current?.click()
                    }}
                  >
                    {deviceSongs.length && deviceChecklist
                      ? `Add the ${deviceSongs.length < deviceAll ? `${plural(deviceSongs.length, 'new song')}` : plural(deviceSongs.length, 'song')} from the MD checklist for ${dayMonth(deviceChecklist.date)}`
                      : 'Add songs from the MD’s checklist…'}
                  </Button>
                  {stacked && (
                    <Button
                      ref={columnsBtnRef}
                      variant="ghost"
                      size="sm"
                      className="addbtn"
                      leftSection={<IconColumns3 size={16} aria-hidden="true" />}
                      aria-expanded={tray === 'columns'}
                      aria-controls={tray === 'columns' ? ids.columns : undefined}
                      onClick={() => openTray('columns')}
                    >
                      Edit columns
                    </Button>
                  )}
                  {stacked && columnsTray}
                  <input
                    ref={checklistInput}
                    type="file"
                    hidden
                    accept={DOC_OPEN_ACCEPT}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) openChecklistFile(f)
                    }}
                  />
                </div>
              </div>
            </div>
          </SheetContext.Provider>
        </>
      ) : (
        <section className="rs__export md__preview on-cloth" aria-label="Preview and export">
          <div className="rs__w">
            <RunsheetExport runsheet={rs} visible={view === 'preview'} />
          </div>
        </section>
      )}
    </SheetRoot>
  )
}

/** Sunday, service time, occasion and church: under the bar when asked for. */
function Details({
  ids,
  rs,
  services,
  onDate,
  onService,
  onTitle,
  onChurch,
}: {
  ids: { date: string; service: string; serviceErr: string; title: string; church: string }
  rs: Runsheet
  services: number[]
  onDate: (date: string) => void
  onService: (minutes: number) => void
  onTitle: (title: string) => void
  onChurch: (church: string) => void
}) {
  const [text, setText] = useState(formatTime(rs.service))
  const [error, setError] = useState(false)
  // Changed from elsewhere (a typed time on a row, Undo): show it.
  useEffect(() => setText(formatTime(rs.service)), [rs.service])

  function commit() {
    const m = parseTime(text, rs.service)
    if (m === null) {
      setError(!!text.trim())
      if (!text.trim()) setText(formatTime(rs.service))
      return
    }
    setError(false)
    setText(formatTime(m))
    onService(m)
  }

  return (
    <div className="mdsetup__meta rs__setupmeta rs__detailfields">
      <DateField id={ids.date} date={rs.date} onChange={onDate} />
      <div className="field">
        <label className="field__label" htmlFor={ids.service}>
          Service time
        </label>
        <TimeCombo
          id={ids.service}
          value={text}
          options={services}
          invalid={error}
          describedBy={error ? ids.serviceErr : undefined}
          onChange={(t) => {
            setText(t)
            setError(false)
            // A time picked from the list counts at once.
            if (services.some((m) => formatTime(m) === t)) {
              const m = parseTime(t)
              if (m !== null) onService(m)
            }
          }}
          onEnter={commit}
          onBlur={commit}
        />
        {error && <FieldError id={ids.serviceErr}>{TIME_ERROR}</FieldError>}
      </div>
      <div className="field rs__setup-occasion">
        <label className="field__label" htmlFor={ids.title}>
          Occasion <span className="field__optional">optional</span>
        </label>
        <input
          id={ids.title}
          className="input"
          value={rs.title}
          placeholder="e.g. Christmas Day Celebration"
          onChange={(e) => onTitle(e.target.value)}
        />
      </div>
      <div className="field rs__setup-church">
        <label className="field__label" htmlFor={ids.church}>
          Church or team name <span className="field__optional">optional</span>
        </label>
        <input
          id={ids.church}
          className="input"
          value={rs.church}
          placeholder="Printed at the top of the sheet"
          onChange={(e) => onChurch(e.target.value)}
        />
      </div>
    </div>
  )
}

/** The runsheet's keys, under the file bar when asked for. */
function RunsheetKeys() {
  const shift = isMac ? '⇧' : 'Shift'
  const alt = isMac ? '⌥' : 'Alt'
  const mod = isMac ? '⌘' : 'Ctrl'
  return (
    <KeyHints
      rows={[
        {
          id: 'rskeys-writing',
          label: 'Writing',
          items: [
            <>
              <K>Enter</K> next field, then a new row
            </>,
            <>
              <K>{shift}</K>
              <K>Enter</K> line break
            </>,
            <>
              <K>↑</K>
              <K>↓</K> fields; on a length, ±1 min
            </>,
            <>
              <K>{shift}</K>
              <K>↑</K>
              <K>↓</K> length ±5 min
            </>,
            <>
              <K>{mod}</K>
              <K>Z</K> undo
            </>,
            <>
              <K>{shift}</K>
              <K>{mod}</K>
              <K>Z</K> redo
            </>,
            <>
              <K>{mod}</K>
              <K>S</K> save
            </>,
            <>
              <K>{mod}</K>
              <K>O</K> open
            </>,
          ],
        },
        {
          id: 'rskeys-rows',
          label: 'Rows',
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
              <K>S</K> service starts here
            </>,
          ],
        },
      ]}
    />
  )
}
