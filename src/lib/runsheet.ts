/*
 * Runsheet: the timed order of service the media, audio, MM and lights teams
 * follow. The data model, its builders and a pure reducer, built the way
 * checklist.ts is: everything addressed by id, never by index, and Undo by
 * putting the whole runsheet back.
 *
 * A runsheet is a flat list of rows. A section row ("Pre service", "Worship")
 * heads the item rows after it, up to the next section; item rows may come
 * before the first section too. Items carry a length, a song flag and key,
 * notes, and one cell per team column.
 *
 * Start times are never stored. runsheet-time.ts works them out from the
 * lengths, the service time and the anchor: the item row that starts the
 * service. Rows above it count back from the service time; rows below follow.
 */

import { allSongs, nextSunday, uid, type Checklist } from './checklist'
import { MAX_MINUTES, computeTimes, parseMinutes, parseTime, wrap } from './runsheet-time'

export interface RunColumn {
  id: string
  name: string
}

export interface RunSection {
  kind: 'section'
  id: string
  title: string
}

export interface RunItem {
  kind: 'item'
  id: string
  title: string
  /** 0 is a marker row: it shows a time and takes none. */
  minutes: number
  song: boolean
  /** '' when not set. */
  key: string
  notes: string
  /** By column id. An empty cell is left out. */
  cells: Record<string, string>
}

export type RunRow = RunSection | RunItem

export interface Runsheet {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** The service time, in minutes after midnight, 0–1439 (360 = 6:00am). */
  service: number
  /** The item row that starts at `service`. */
  anchorId: string | null
  /** The occasion, e.g. "Christmas Day Celebration". */
  title: string
  church: string
  columns: RunColumn[]
  rows: RunRow[]
}

/** Remembered between runsheets: the team columns, the church and its service times. */
export interface RunsheetTemplate {
  columns: string[]
  church: string
  /** Service times this church has used, sorted, for the setup's picker. */
  services: number[]
}

export interface SongRef {
  title: string
  /** '' when not set. */
  key: string
}

export const DEFAULT_COLUMNS = ['People', 'Audio', 'MM', 'Lights']
export const MAX_COLUMNS = 6
/** A song's length when it's added from a list. */
export const SONG_MINUTES = 5
/** The service time a file falls back to when it doesn't say (10:00am). */
export const DEFAULT_SERVICE = 600

export const DEFAULT_TEMPLATE: RunsheetTemplate = {
  columns: DEFAULT_COLUMNS,
  church: '',
  services: [],
}

/* ---- factories ----------------------------------------------------------- */

export function newColumn(name = ''): RunColumn {
  return { id: uid(), name }
}

export function newSection(title = ''): RunSection {
  return { kind: 'section', id: uid(), title }
}

/** An item row; with no length, until one is typed, so adding it moves nothing. */
export function newItem(fields: Partial<Omit<RunItem, 'kind' | 'id'>> = {}): RunItem {
  return { kind: 'item', id: uid(), title: '', minutes: 0, song: false, key: '', notes: '', cells: {}, ...fields }
}

/** Song rows for `addSongs` or a builder: SONG_MINUTES each. */
export function songRows(songs: SongRef[], minutes = SONG_MINUTES): RunItem[] {
  return songs.map((s) => newItem({ title: s.title, key: s.key, minutes, song: true }))
}

/* ---- derived helpers ----------------------------------------------------- */

export const isItem = (row: RunRow): row is RunItem => row.kind === 'item'

/** The row that starts the service: the anchor, or the first item when it has none. */
export function anchorRow(rs: Runsheet): RunItem | null {
  const items = rs.rows.filter(isItem)
  return items.find((r) => r.id === rs.anchorId) ?? items[0] ?? null
}

/** The section a row sits in, or null before the first section. */
export function sectionOf(rs: Runsheet, rowId: string): RunSection | null {
  let section: RunSection | null = null
  for (const row of rs.rows) {
    if (row.kind === 'section') section = row
    if (row.id === rowId) return row.kind === 'section' ? row : section
  }
  return null
}

const isPeople = (c: RunColumn) => c.name.trim().toLowerCase() === 'people'

/** The People column, which Duplicate can empty. */
export function peopleColumn(rs: Runsheet): RunColumn | null {
  return rs.columns.find(isPeople) ?? null
}

/** The songs on an MD checklist, in running order: cues and unnamed songs left out. */
export function songsFromChecklist(c: Checklist): SongRef[] {
  return allSongs(c)
    .map((s) => ({ title: s.name.trim(), key: s.key.trim() }))
    .filter((s) => s.title)
}

/** The songs not already on the runsheet as songs, matched by title. */
export function missingSongs(rs: Runsheet, songs: SongRef[]): SongRef[] {
  const name = (t: string) => t.trim().toLowerCase()
  const have = new Set(rs.rows.filter((r) => r.kind === 'item' && r.song).map((r) => name(r.title)))
  return songs.filter((s) => !have.has(name(s.title)))
}

/* ---- builders ------------------------------------------------------------ */

export interface RunsheetMeta {
  date: string
  service: number
  title?: string
  /** Defaults to the template's church. */
  church?: string
}

function sheet(meta: RunsheetMeta, t: RunsheetTemplate, rows: RunRow[], anchorId: string | null): Runsheet {
  return {
    id: uid(),
    date: meta.date,
    service: wrap(Math.round(meta.service)),
    anchorId,
    title: (meta.title ?? '').trim(),
    church: (meta.church ?? t.church).trim(),
    columns: t.columns.slice(0, MAX_COLUMNS).map((name) => newColumn(name)),
    rows,
  }
}

/** One section and one empty row, which starts the service. */
export function buildBlank(meta: RunsheetMeta, t: RunsheetTemplate): Runsheet {
  const first = newItem()
  return sheet(meta, t, [newSection('Service'), first], first.id)
}

/**
 * The shape of the reference sheets, with generic titles and no people: Pre
 * service, Service (the countdown), Worship and Post service. The first
 * worship song starts the service; with no songs, one empty song row stands
 * in for them.
 */
export function buildUsual(meta: RunsheetMeta, t: RunsheetTemplate, songs: SongRef[] = []): Runsheet {
  const worship = songs.length ? songRows(songs) : [newItem({ minutes: SONG_MINUTES, song: true })]
  const rows: RunRow[] = [
    newSection('Pre service'),
    newItem({ title: 'Atmosphere music', minutes: 10 }),
    newSection('Service'),
    newItem({ title: 'Countdown', minutes: 5 }),
    newSection('Worship'),
    ...worship,
    newItem({ title: 'Prayer & welcome', minutes: 5 }),
    newItem({ title: 'Offering', minutes: 4 }),
    newItem({ title: 'Announcements', minutes: 5 }),
    newItem({ title: 'Sermon', minutes: 30 }),
    newItem({ title: 'Commitment', minutes: 10 }),
    newSection('Post service'),
    newItem({ title: 'Atmosphere music', minutes: 15 }),
  ]
  return sheet(meta, t, rows, worship[0].id)
}

/**
 * A copy with fresh ids everywhere and the anchor carried across: Duplicate
 * for another service, and Start from a copy. `clearPeople` empties the
 * People column only.
 */
export function copyRunsheet(
  rs: Runsheet,
  opts: { service?: number; date?: string; clearPeople?: boolean } = {},
): Runsheet {
  const colIds = new Map(rs.columns.map((c) => [c.id, uid()]))
  const cleared = new Set(opts.clearPeople ? rs.columns.filter(isPeople).map((c) => c.id) : [])
  const rowIds = new Map<string, string>()
  const rows = rs.rows.map((row): RunRow => {
    const id = uid()
    if (!rowIds.has(row.id)) rowIds.set(row.id, id)
    if (row.kind === 'section') return { ...row, id }
    const cells: Record<string, string> = {}
    for (const [col, value] of Object.entries(row.cells)) {
      const to = colIds.get(col)
      if (to && value && !cleared.has(col)) cells[to] = value
    }
    return { ...row, id, cells }
  })
  return {
    ...rs,
    id: uid(),
    date: opts.date ?? rs.date,
    service: opts.service === undefined ? rs.service : wrap(Math.round(opts.service)),
    anchorId: rs.anchorId ? (rowIds.get(rs.anchorId) ?? null) : null,
    columns: rs.columns.map((c) => ({ id: colIds.get(c.id)!, name: c.name })),
    rows,
  }
}

/* ---- reducer ------------------------------------------------------------- */

type Meta = Partial<Pick<Runsheet, 'date' | 'title' | 'church'>>

/** For a section row only `title` applies. `cells` merges; an empty value clears that cell. */
export type RowPatch = Partial<Omit<RunItem, 'kind' | 'id'>>

/** Where a new row goes: after a row, at an index, or last in a section. Default: the end. */
export type RowPlace = { after: string } | { index: number } | { endOf: string }

export type RunsheetAction =
  | { type: 'replace'; runsheet: Runsheet | null }
  | { type: 'meta'; patch: Meta }
  /** The service time itself; every row moves with it. */
  | { type: 'setService'; minutes: number }
  /** A time typed on a row: the whole sheet shifts so that row starts then. */
  | { type: 'setTimeAt'; id: string; minutes: number }
  /** Built with newItem or newSection, so the caller knows its id. */
  | { type: 'addRow'; row: RunRow; at?: RowPlace }
  | { type: 'updateRow'; id: string; patch: RowPatch }
  | { type: 'moveRow'; id: string; to: number }
  | { type: 'moveRow'; id: string; by: number }
  /** Removing the anchor hands it to the next item row, else the previous one. */
  | { type: 'removeRow'; id: string }
  /** The service starts at this item row. The service time stays; the times recount. */
  | { type: 'setAnchor'; id: string }
  /**
   * Songs built with songRows(), into the Worship section (else at the end):
   * first into its empty song rows, then after its last song. With no anchor,
   * the first of them starts the service.
   */
  | { type: 'addSongs'; rows: RunItem[] }
  | { type: 'addColumn'; column: RunColumn; index?: number }
  | { type: 'renameColumn'; id: string; name: string }
  /** Its cells go with it. */
  | { type: 'removeColumn'; id: string }
  | { type: 'moveColumn'; id: string; to: number }
  | { type: 'moveColumn'; id: string; by: number }

function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = list.slice()
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

function insertAt<T>(list: T[], items: T[], index?: number): T[] {
  const next = list.slice()
  const at = index === undefined ? next.length : Math.max(0, Math.min(index, next.length))
  next.splice(at, 0, ...items)
  return next
}

const clampMinutes = (n: number) =>
  Number.isFinite(n) ? Math.max(0, Math.min(MAX_MINUTES, Math.round(n))) : 0

/** Cells with something in them. */
function filled(cells: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [id, value] of Object.entries(cells)) if (typeof value === 'string' && value) out[id] = value
  return out
}

function placeIndex(rows: RunRow[], at?: RowPlace): number {
  if (!at) return rows.length
  if ('index' in at) return at.index
  if ('after' in at) {
    const i = rows.findIndex((r) => r.id === at.after)
    return i < 0 ? rows.length : i + 1
  }
  const s = rows.findIndex((r) => r.id === at.endOf && r.kind === 'section')
  if (s < 0) return rows.length
  const next = rows.findIndex((r, i) => i > s && r.kind === 'section')
  return next < 0 ? rows.length : next
}

function patchRow(row: RunRow, patch: RowPatch): RunRow {
  if (row.kind === 'section') return patch.title === undefined ? row : { ...row, title: patch.title }
  const next: RunItem = { ...row, ...patch, kind: 'item', id: row.id }
  if (patch.minutes !== undefined) next.minutes = clampMinutes(patch.minutes)
  if (patch.cells) next.cells = filled({ ...row.cells, ...patch.cells })
  return next
}

/** A song row with nothing in it yet: the stand-in the usual shape leaves for songs. */
const isBlankSong = (r: RunRow) =>
  r.kind === 'item' &&
  r.song &&
  !r.title.trim() &&
  !r.key.trim() &&
  !r.notes.trim() &&
  Object.values(r.cells).every((v) => !v.trim())

const hasAnchor = (rs: Pick<Runsheet, 'rows' | 'anchorId'>) =>
  rs.rows.some((r) => r.kind === 'item' && r.id === rs.anchorId)

export function runsheetReducer(state: Runsheet | null, action: RunsheetAction): Runsheet | null {
  if (action.type === 'replace') return action.runsheet
  if (!state) return state
  const rs = state

  switch (action.type) {
    case 'meta':
      return { ...rs, ...action.patch }

    case 'setService':
      if (!Number.isFinite(action.minutes)) return rs
      return { ...rs, service: wrap(Math.round(action.minutes)) }

    case 'setTimeAt': {
      const at = computeTimes(rs).rows.get(action.id)
      if (!at || !Number.isFinite(action.minutes)) return rs
      return { ...rs, service: wrap(rs.service + Math.round(action.minutes) - at.start) }
    }

    case 'addRow': {
      if (rs.rows.some((r) => r.id === action.row.id)) return rs
      const rows = insertAt(rs.rows, [action.row], placeIndex(rs.rows, action.at))
      // The first item on a sheet with none starts the service.
      const anchorId = action.row.kind === 'item' && !rs.rows.some(isItem) ? action.row.id : rs.anchorId
      return { ...rs, rows, anchorId }
    }

    case 'updateRow':
      return { ...rs, rows: rs.rows.map((r) => (r.id === action.id ? patchRow(r, action.patch) : r)) }

    case 'moveRow': {
      const from = rs.rows.findIndex((r) => r.id === action.id)
      const to = 'to' in action ? action.to : from + action.by
      const rows = move(rs.rows, from, to)
      return rows === rs.rows ? rs : { ...rs, rows }
    }

    case 'removeRow': {
      const i = rs.rows.findIndex((r) => r.id === action.id)
      if (i < 0) return rs
      let anchorId = rs.anchorId
      if (anchorId === action.id) {
        const heir = rs.rows.slice(i + 1).find(isItem) ?? rs.rows.slice(0, i).reverse().find(isItem)
        anchorId = heir?.id ?? null
      }
      return { ...rs, rows: rs.rows.filter((r) => r.id !== action.id), anchorId }
    }

    case 'setAnchor':
      return rs.rows.some((r) => r.id === action.id && r.kind === 'item') ? { ...rs, anchorId: action.id } : rs

    case 'addSongs': {
      const incoming = action.rows.filter((r) => !rs.rows.some((x) => x.id === r.id))
      if (!incoming.length) return rs
      let rows = rs.rows.slice()
      let anchorId = rs.anchorId
      const s = rows.findIndex((r) => r.kind === 'section' && r.title.trim().toLowerCase() === 'worship')
      if (s < 0) rows.push(...incoming)
      else {
        const queue = incoming.slice()
        const next = rows.findIndex((r, i) => i > s && r.kind === 'section')
        const stop = next < 0 ? rows.length : next
        // Empty song rows are filled first, in order; one that started the
        // service hands that to the song that takes its place.
        for (let i = s + 1; i < stop && queue.length; i++) {
          if (!isBlankSong(rows[i])) continue
          const song = queue.shift()!
          if (anchorId === rows[i].id) anchorId = song.id
          rows[i] = song
        }
        // The rest after the section's last song, or at its top.
        let at = s + 1
        for (let i = s + 1; i < stop; i++) {
          const r = rows[i]
          if (r.kind === 'item' && r.song) at = i + 1
        }
        rows = insertAt(rows, queue, at)
      }
      if (!hasAnchor(rs)) anchorId = incoming[0].id
      return { ...rs, rows, anchorId }
    }

    case 'addColumn':
      if (rs.columns.length >= MAX_COLUMNS || rs.columns.some((c) => c.id === action.column.id)) return rs
      return { ...rs, columns: insertAt(rs.columns, [action.column], action.index) }

    case 'renameColumn':
      return {
        ...rs,
        columns: rs.columns.map((c) => (c.id === action.id ? { ...c, name: action.name } : c)),
      }

    case 'removeColumn': {
      if (!rs.columns.some((c) => c.id === action.id)) return rs
      return {
        ...rs,
        columns: rs.columns.filter((c) => c.id !== action.id),
        rows: rs.rows.map((r) => {
          if (r.kind === 'section' || !(action.id in r.cells)) return r
          const { [action.id]: _drop, ...cells } = r.cells
          void _drop
          return { ...r, cells }
        }),
      }
    }

    case 'moveColumn': {
      const from = rs.columns.findIndex((c) => c.id === action.id)
      const to = 'to' in action ? action.to : from + action.by
      const columns = move(rs.columns, from, to)
      return columns === rs.columns ? rs : { ...rs, columns }
    }
  }
}

/* ---- data from a file or storage ----------------------------------------- */

type Loose = Record<string, unknown>
const record = (x: unknown): Loose | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Loose) : null
const text = (x: unknown) => (typeof x === 'string' ? x : '')
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])

function minutesOf(x: unknown): number {
  if (typeof x === 'number') return clampMinutes(x)
  if (typeof x === 'string') return parseMinutes(x) ?? 0
  return 0
}

function serviceOf(x: unknown): number {
  if (typeof x === 'number' && Number.isFinite(x)) return wrap(Math.round(x))
  if (typeof x === 'string') return parseTime(x) ?? DEFAULT_SERVICE
  return DEFAULT_SERVICE
}

/**
 * Rebuilds a runsheet read out of a file. Anything unknown is dropped,
 * missing text becomes '', lengths are kept to 0–600, and every id is fresh
 * (the anchor and the cells follow their rows and columns), so a damaged or
 * hand-edited file can't break the reducer or the renderer. An anchor that
 * isn't one of the items is left null: the first item then starts the service.
 */
export function normalizeRunsheet(x: unknown): Runsheet | null {
  const r = record(x)
  if (!r || !Array.isArray(r.rows)) return null

  const colIds = new Map<string, string>()
  const columns: RunColumn[] = []
  for (const c of list(r.columns)) {
    const col = typeof c === 'string' ? { name: c } : record(c)
    if (!col) continue
    const column = newColumn(text(col.name))
    const old = text(col.id)
    if (old && !colIds.has(old)) colIds.set(old, column.id)
    columns.push(column)
  }

  const rowIds = new Map<string, string>()
  const rows: RunRow[] = []
  for (const x of r.rows) {
    const row = record(x)
    let next: RunRow
    if (row?.kind === 'section') next = newSection(text(row.title))
    else if (row?.kind === 'item') {
      const cells: Record<string, string> = {}
      for (const [col, value] of Object.entries(record(row.cells) ?? {})) {
        const to = colIds.get(col)
        if (to && typeof value === 'string' && value) cells[to] = value
      }
      next = newItem({
        title: text(row.title),
        minutes: minutesOf(row.minutes),
        song: row.song === true,
        key: text(row.key),
        notes: text(row.notes),
        cells,
      })
    } else continue
    const old = text(row.id)
    if (old && !rowIds.has(old)) rowIds.set(old, next.id)
    rows.push(next)
  }

  const anchor = rowIds.get(text(r.anchorId))
  const date = text(r.date)
  return {
    id: uid(),
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : nextSunday(),
    service: serviceOf(r.service),
    anchorId: anchor && rows.some((row) => row.id === anchor && row.kind === 'item') ? anchor : null,
    title: text(r.title),
    church: text(r.church),
    columns,
    rows,
  }
}

/** Loose structural check for data coming back out of localStorage. */
export function isRunsheet(x: unknown): x is Runsheet {
  const r = x as Runsheet
  return (
    !!r &&
    typeof r.id === 'string' &&
    typeof r.date === 'string' &&
    typeof r.service === 'number' &&
    (r.anchorId === null || typeof r.anchorId === 'string') &&
    Array.isArray(r.columns) &&
    Array.isArray(r.rows) &&
    r.rows.every(
      (row) =>
        !!row &&
        typeof row.id === 'string' &&
        (row.kind === 'section' ||
          (row.kind === 'item' && typeof row.minutes === 'number' && !!row.cells && typeof row.cells === 'object')),
    )
  )
}
