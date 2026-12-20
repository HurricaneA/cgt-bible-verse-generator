/*
 * MD checklist: the data model, the skeleton builder, and a pure reducer.
 *
 * Shape: Checklist → sets (titled groups, e.g. "Carols", "Worship") → items
 * (songs and cues) → parts (the blocks of a song: intro, chorus, a note…).
 * Everything is addressed by id, never by index, so a stale closure in an Undo
 * toast can't touch the wrong row.
 *
 * A song may carry a chord sheet (chordsheet.ts). Its title and key are the
 * song's name and key; its sections carry the notes that would otherwise be
 * the song's intro, verse, chorus… parts.
 */

import {
  attachSheet,
  cloneSheet,
  detachSheet,
  isAdded,
  normalizeSheet,
  rekey,
  setSectionKind,
  type ChordSheet,
  type SheetSection,
} from './chordsheet'

export type PartType =
  | 'intro'
  | 'verse'
  | 'prechorus'
  | 'chorus'
  | 'bridge'
  | 'interlude'
  | 'ending'
  | 'chords'
  | 'progression'
  | 'transition'
  | 'note'

export type EndingStyle = 'crash' | 'continue' | 'other'

export interface Part {
  id: string
  type: PartType
  text: string
  /** Ending parts only. */
  ending?: EndingStyle
  /** Note parts only: printed as a highlighted "Remember". */
  remember?: boolean
}

export interface Song {
  kind: 'song'
  id: string
  name: string
  /** '' when not chosen yet. */
  key: string
  parts: Part[]
  collapsed?: boolean
  /** The chord sheet, when one was imported for this song. */
  sheet?: ChordSheet
}

/** A non-song moment in the service: Announcement, Mingle time, Closer… */
export interface Cue {
  kind: 'cue'
  id: string
  label: string
  text: string
}

export type Item = Song | Cue

export interface ChecklistSet {
  id: string
  title: string
  items: Item[]
}

export interface Checklist {
  id: string
  /** YYYY-MM-DD */
  date: string
  title: string
  church: string
  sets: ChecklistSet[]
}

/* ---- part catalogue ------------------------------------------------------ */

export interface PartInfo {
  label: string
  /** Longer name for the add tray, where there's room. */
  longLabel?: string
  group: 'song' | 'cue'
  placeholder: string
}

// Placeholders are lifted from real checklists, so the hint shows the kind of
// thing that's worth writing down, not a description of the field.
export const PARTS: Record<PartType, PartInfo> = {
  intro: { label: 'Intro', group: 'song', placeholder: 'e.g. Pads only till “Paralogam Thirakka”' },
  verse: { label: 'Verse', group: 'song', placeholder: 'e.g. Verse 1 soft, full band from verse 2' },
  prechorus: { label: 'Pre-chorus', group: 'song', placeholder: 'e.g. Build on the toms' },
  chorus: { label: 'Chorus', group: 'song', placeholder: 'e.g. Repeat with slight activity and build' },
  bridge: { label: 'Bridge', group: 'song', placeholder: 'e.g. Twice, pads only the first time' },
  interlude: { label: 'Interlude', group: 'song', placeholder: 'e.g. Lead guitar, 4 bars' },
  ending: { label: 'Ending', group: 'song', placeholder: 'e.g. Crash in F' },
  chords: { label: 'Chords', group: 'cue', placeholder: 'e.g. D F#m G | Bm A G' },
  progression: {
    label: 'Between songs',
    longLabel: 'Between-song progression',
    group: 'cue',
    placeholder: 'e.g. F Am Bb C',
  },
  transition: { label: 'Transition', group: 'cue', placeholder: 'e.g. F to Bb' },
  note: { label: 'Note', group: 'cue', placeholder: 'e.g. Remember the pause in the chorus' },
}

export const PART_ORDER: PartType[] = [
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'interlude',
  'ending',
  'chords',
  'progression',
  'transition',
  'note',
]

export const ENDINGS: { value: EndingStyle; label: string }[] = [
  { value: 'crash', label: 'Crash' },
  { value: 'continue', label: 'Continue' },
  { value: 'other', label: 'Other' },
]

export const CUE_PRESETS = ['Announcement', 'Mingle time', 'Closer', 'Offering', 'Prayer']

const MAJOR = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR = ['Cm', 'C#m', 'Dm', 'D#m', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm']
export const KEYS = [...MAJOR, ...MINOR]

/**
 * The same key by its other name, where the list has only one spelling: typed
 * as "D#", it's found as Eb. The key itself is stored as the list spells it.
 */
export const KEY_ALIASES: Record<string, string[]> = {
  Eb: ['D#'],
  Ab: ['G#'],
  Bb: ['A#'],
  'C#m': ['Dbm'],
  'F#m': ['Gbm'],
  'G#m': ['Abm'],
  Bbm: ['A#m'],
}

/* ---- factories ----------------------------------------------------------- */

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function newPart(type: PartType): Part {
  const part: Part = { id: uid(), type, text: '' }
  if (type === 'ending') part.ending = 'crash'
  return part
}

/**
 * A part that says nothing yet: no text, and no choice that prints on its own
 * (an Ending's Crash or Continue does). Kept in the file, left off the band's
 * sheet and message. An empty Remember has nothing to remember.
 */
export function isBlankPart(p: Part): boolean {
  return !p.text.trim() && p.type !== 'ending'
}

/** The patch that turns a part into another type, dropping what no longer applies. */
export function retype(part: Part, type: PartType): Partial<Omit<Part, 'id'>> {
  return {
    type,
    ending: type === 'ending' ? (part.ending ?? 'crash') : undefined,
    remember: type === 'note' ? part.remember : undefined,
  }
}

export function newSong(parts: PartType[] = []): Song {
  return { kind: 'song', id: uid(), name: '', key: '', parts: parts.map(newPart) }
}

export function newCue(label = ''): Cue {
  return { kind: 'cue', id: uid(), label, text: '' }
}

export function newSet(title = ''): ChecklistSet {
  return { id: uid(), title, items: [] }
}

/** Deep copy with fresh ids, so the copy and the original never collide. */
export function cloneItem(item: Item): Item {
  if (item.kind === 'cue') return { ...item, id: uid() }
  return {
    ...item,
    id: uid(),
    parts: item.parts.map((p) => ({ ...p, id: uid() })),
    ...(item.sheet ? { sheet: cloneSheet(item.sheet) } : {}),
  }
}

/* ---- dates --------------------------------------------------------------- */

function iso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Today if it's Sunday (prepping that morning), otherwise the coming Sunday. */
export function nextSunday(from = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7))
  return iso(d)
}

/** "Sunday, 20 December 2026". Parsed as a local date, not UTC midnight. */
export function longDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, d))
}

/* ---- skeleton template --------------------------------------------------- */

export interface SkeletonSet {
  id: string
  title: string
  songs: number
}

/**
 * The shape of a typical Sunday, remembered between weeks. Songs change every
 * week, so only the structure is kept, never the names or notes.
 */
export interface SkeletonTemplate {
  /** Blank: one song, parts added as you go. Shape: the sets and blocks below. */
  start: 'blank' | 'shape'
  church: string
  sets: SkeletonSet[]
  commitmentSongs: number
  songParts: PartType[]
  commitmentParts: PartType[]
  moments: string[]
}

export const DEFAULT_TEMPLATE: SkeletonTemplate = {
  start: 'blank',
  church: '',
  sets: [{ id: 'worship', title: 'Worship', songs: 4 }],
  commitmentSongs: 1,
  songParts: ['intro', 'ending', 'transition'],
  commitmentParts: ['intro', 'chords'],
  moments: ['Announcement', 'Mingle time', 'Closer'],
}

export const MOMENTS = ['Announcement', 'Mingle time', 'Closer']

/**
 * Builds the running order the paper sheet follows: any extra sets (e.g.
 * carols), the worship songs, Announcement and Mingle time, then the
 * commitment song(s) and the Closer.
 */
export function buildSkeleton(
  t: SkeletonTemplate,
  meta: { date: string; title: string },
): Checklist {
  const sets: ChecklistSet[] = t.sets.map((s) => ({
    id: uid(),
    title: s.title.trim(),
    items: Array.from({ length: s.songs }, () => newSong(t.songParts)),
  }))
  if (sets.length === 0) sets.push(newSet('Worship'))

  const last = sets[sets.length - 1]
  for (const m of ['Announcement', 'Mingle time']) {
    if (t.moments.includes(m)) last.items.push(newCue(m))
  }

  const closer = t.moments.includes('Closer')
  if (t.commitmentSongs > 0) {
    const commitment = newSet('Commitment')
    for (let i = 0; i < t.commitmentSongs; i++) {
      commitment.items.push(newSong(t.commitmentParts))
    }
    if (closer) commitment.items.push(newCue('Closer'))
    sets.push(commitment)
  } else if (closer) {
    last.items.push(newCue('Closer'))
  }

  return { id: uid(), date: meta.date, title: meta.title.trim(), church: t.church.trim(), sets }
}

/** The bare minimum: one set holding one song with no parts yet. */
export function buildBlank(church: string, meta: { date: string; title: string }): Checklist {
  const set = newSet('Worship')
  set.items.push(newSong())
  return { id: uid(), date: meta.date, title: meta.title.trim(), church: church.trim(), sets: [set] }
}

/* ---- derived helpers ----------------------------------------------------- */

/** Every song in running order, across sets. */
export function allSongs(c: Checklist): Song[] {
  return c.sets.flatMap((s) => s.items.filter((i): i is Song => i.kind === 'song'))
}

/** "F to Bb", from this song's key to the next song's, when both are known. */
export function suggestTransition(c: Checklist, songId: string): string | null {
  const songs = allSongs(c)
  const i = songs.findIndex((s) => s.id === songId)
  const from = songs[i]?.key
  const to = songs[i + 1]?.key
  if (!from || !to) return null
  return from === to ? `Stay in ${from}` : `${from} to ${to}`
}

/**
 * Song numbers within a set. A set with a single song (usually the commitment
 * song) gets no number — "Song 1 of 1" says nothing.
 */
export function songNumbers(set: ChecklistSet): Map<string, number> {
  const songs = set.items.filter((i) => i.kind === 'song')
  const map = new Map<string, number>()
  if (songs.length > 1) songs.forEach((s, i) => map.set(s.id, i + 1))
  return map
}

export function isTamil(text: string): boolean {
  return /[஀-௿]/.test(text)
}

/* ---- reducer ------------------------------------------------------------- */

type Meta = Partial<Pick<Checklist, 'date' | 'title' | 'church'>>

export type Action =
  | { type: 'replace'; checklist: Checklist | null }
  | { type: 'meta'; patch: Meta }
  | { type: 'addSet'; set: ChecklistSet; index?: number }
  | { type: 'updateSet'; setId: string; title: string }
  | { type: 'moveSet'; from: number; to: number }
  | { type: 'removeSet'; setId: string }
  | { type: 'addItem'; setId: string; item: Item; index?: number }
  | { type: 'updateSong'; songId: string; patch: Partial<Omit<Song, 'kind' | 'id' | 'parts'>> }
  | { type: 'updateCue'; cueId: string; patch: Partial<Omit<Cue, 'kind' | 'id'>> }
  | { type: 'moveItem'; setId: string; from: number; to: number }
  | { type: 'moveItemToSet'; itemId: string; toSetId: string }
  | { type: 'removeItem'; itemId: string }
  | { type: 'addPart'; songId: string; part: Part; index?: number }
  | { type: 'updatePart'; songId: string; partId: string; patch: Partial<Omit<Part, 'id'>> }
  | { type: 'movePart'; songId: string; from: number; to: number }
  | { type: 'removePart'; songId: string; partId: string }
  | { type: 'collapseAll'; collapsed: boolean }
  /** A sheet for a song: see attachSheet in chordsheet.ts. */
  | { type: 'attachSheet'; songId: string; sheet: ChordSheet; title: string; key: string }
  /** The sheet off a song; its notes become parts. */
  | { type: 'detachSheet'; songId: string }
  | { type: 'updateSection'; songId: string; sectionId: string; note: string }
  /** Chorus, Verse… picked on the card: renames the section and renumbers its kind. */
  | { type: 'setSectionKind'; songId: string; sectionId: string; kind: string }
  /** A repeat or cue added on the card, at `index` in the sheet. */
  | { type: 'addSection'; songId: string; section: SheetSection; index: number }
  /** Only sections added on the card can be removed or moved; the sheet's own keep their order. */
  | { type: 'removeSection'; songId: string; sectionId: string }
  | { type: 'moveSection'; songId: string; sectionId: string; to: number }
  /** From the sheet's Markdown: nothing is transposed. */
  | { type: 'setSheet'; songId: string; sheet: ChordSheet; name?: string; key?: string }
  /**
   * A song's sheet, name, key and parts put back as they were, for Undo of a
   * whole-sheet change (import, replace, remove). Whether it's collapsed stays.
   */
  | { type: 'restoreSong'; song: Song }

function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = list.slice()
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

function insert<T>(list: T[], item: T, index?: number): T[] {
  const next = list.slice()
  const at = index === undefined ? next.length : Math.max(0, Math.min(index, next.length))
  next.splice(at, 0, item)
  return next
}

function mapSongs(c: Checklist, songId: string, fn: (s: Song) => Song): Checklist {
  return {
    ...c,
    sets: c.sets.map((set) =>
      set.items.some((i) => i.id === songId)
        ? {
            ...set,
            items: set.items.map((i) => (i.id === songId && i.kind === 'song' ? fn(i) : i)),
          }
        : set,
    ),
  }
}

export function checklistReducer(state: Checklist | null, action: Action): Checklist | null {
  if (action.type === 'replace') return action.checklist
  if (!state) return state
  const c = state

  switch (action.type) {
    case 'meta':
      return { ...c, ...action.patch }

    case 'addSet':
      return { ...c, sets: insert(c.sets, action.set, action.index) }

    case 'updateSet':
      return {
        ...c,
        sets: c.sets.map((s) => (s.id === action.setId ? { ...s, title: action.title } : s)),
      }

    case 'moveSet':
      return { ...c, sets: move(c.sets, action.from, action.to) }

    case 'removeSet':
      return { ...c, sets: c.sets.filter((s) => s.id !== action.setId) }

    case 'addItem':
      return {
        ...c,
        sets: c.sets.map((s) =>
          s.id === action.setId ? { ...s, items: insert(s.items, action.item, action.index) } : s,
        ),
      }

    case 'updateSong':
      // A new key transposes the song's chord sheet with it.
      return mapSongs(c, action.songId, (s) => {
        const { key, ...rest } = action.patch
        const next = { ...s, ...rest }
        return key === undefined || key === s.key ? next : rekey(next, key)
      })

    case 'attachSheet':
      // A replaced sheet hands its notes to the new one, through parts.
      return mapSongs(c, action.songId, (s) =>
        attachSheet(s.sheet ? detachSheet(s) : s, action.sheet, action.title, action.key),
      )

    case 'detachSheet':
      return mapSongs(c, action.songId, detachSheet)

    case 'updateSection':
      return mapSongs(c, action.songId, (s) =>
        s.sheet
          ? {
              ...s,
              sheet: {
                ...s.sheet,
                sections: s.sheet.sections.map((sec) =>
                  sec.id === action.sectionId ? { ...sec, note: action.note } : sec,
                ),
              },
            }
          : s,
      )

    case 'setSectionKind':
      return mapSongs(c, action.songId, (s) =>
        s.sheet ? { ...s, sheet: setSectionKind(s.sheet, action.sectionId, action.kind) } : s,
      )

    case 'addSection':
      return mapSongs(c, action.songId, (s) =>
        s.sheet
          ? { ...s, sheet: { ...s.sheet, sections: insert(s.sheet.sections, action.section, action.index) } }
          : s,
      )

    case 'removeSection':
      return mapSongs(c, action.songId, (s) =>
        s.sheet
          ? {
              ...s,
              sheet: {
                ...s.sheet,
                sections: s.sheet.sections.filter((x) => x.id !== action.sectionId || !isAdded(x)),
              },
            }
          : s,
      )

    case 'moveSection':
      return mapSongs(c, action.songId, (s) => {
        const from = s.sheet?.sections.findIndex((x) => x.id === action.sectionId) ?? -1
        if (!s.sheet || from < 0 || !isAdded(s.sheet.sections[from])) return s
        return { ...s, sheet: { ...s.sheet, sections: move(s.sheet.sections, from, action.to) } }
      })

    case 'setSheet':
      return mapSongs(c, action.songId, (s) => ({
        ...s,
        sheet: action.sheet,
        ...(action.name !== undefined ? { name: action.name } : {}),
        ...(action.key !== undefined ? { key: action.key } : {}),
      }))

    case 'restoreSong':
      return mapSongs(c, action.song.id, (s) => {
        const { sheet, name, key, parts } = action.song
        const { sheet: _drop, ...rest } = s
        void _drop
        return { ...rest, name, key, parts, ...(sheet ? { sheet } : {}) }
      })

    case 'updateCue':
      return {
        ...c,
        sets: c.sets.map((s) => ({
          ...s,
          items: s.items.map((i) =>
            i.id === action.cueId && i.kind === 'cue' ? { ...i, ...action.patch } : i,
          ),
        })),
      }

    case 'moveItem':
      return {
        ...c,
        sets: c.sets.map((s) =>
          s.id === action.setId ? { ...s, items: move(s.items, action.from, action.to) } : s,
        ),
      }

    case 'moveItemToSet': {
      const item = c.sets.flatMap((s) => s.items).find((i) => i.id === action.itemId)
      if (!item || !c.sets.some((s) => s.id === action.toSetId)) return c
      return {
        ...c,
        sets: c.sets.map((s) => {
          const items = s.items.filter((i) => i.id !== action.itemId)
          if (s.id !== action.toSetId) return { ...s, items }
          // A song lands after the set's last song, so trailing cues (the
          // Closer, Announcement…) stay at the end. A cue goes to the end.
          let at = items.length
          if (item.kind === 'song') {
            const lastSong = items.map((i) => i.kind).lastIndexOf('song')
            at = lastSong + 1
          }
          return { ...s, items: insert(items, item, at) }
        }),
      }
    }

    case 'removeItem':
      return {
        ...c,
        sets: c.sets.map((s) =>
          s.items.some((i) => i.id === action.itemId)
            ? { ...s, items: s.items.filter((i) => i.id !== action.itemId) }
            : s,
        ),
      }

    case 'addPart':
      return mapSongs(c, action.songId, (s) => ({
        ...s,
        collapsed: false,
        parts: insert(s.parts, action.part, action.index),
      }))

    case 'updatePart':
      return mapSongs(c, action.songId, (s) => ({
        ...s,
        parts: s.parts.map((p) => (p.id === action.partId ? { ...p, ...action.patch } : p)),
      }))

    case 'movePart':
      return mapSongs(c, action.songId, (s) => ({
        ...s,
        parts: move(s.parts, action.from, action.to),
      }))

    case 'removePart':
      return mapSongs(c, action.songId, (s) => ({
        ...s,
        parts: s.parts.filter((p) => p.id !== action.partId),
      }))

    case 'collapseAll':
      return {
        ...c,
        sets: c.sets.map((s) => ({
          ...s,
          items: s.items.map((i) => (i.kind === 'song' ? { ...i, collapsed: action.collapsed } : i)),
        })),
      }
  }
}

/* ---- data from a file ---------------------------------------------------- */

const PART_TYPES = new Set<string>(PART_ORDER)
const ENDING_STYLES = new Set<string>(ENDINGS.map((e) => e.value))

type Loose = Record<string, unknown>
const record = (x: unknown): Loose | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Loose) : null
const text = (x: unknown) => (typeof x === 'string' ? x : '')
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const present = <T>(x: T | null): x is T => x !== null

function normalizePart(x: unknown): Part | null {
  const p = record(x)
  if (!p || typeof p.type !== 'string' || !PART_TYPES.has(p.type)) return null
  const part: Part = { id: uid(), type: p.type as PartType, text: text(p.text) }
  if (part.type === 'ending') {
    part.ending = ENDING_STYLES.has(text(p.ending)) ? (p.ending as EndingStyle) : 'crash'
  }
  if (part.type === 'note' && p.remember === true) part.remember = true
  return part
}

function normalizeItem(x: unknown): Item | null {
  const i = record(x)
  if (i?.kind === 'cue') return { kind: 'cue', id: uid(), label: text(i.label), text: text(i.text) }
  if (i?.kind === 'song') {
    const parts = list(i.parts).map(normalizePart).filter(present)
    const sheet = normalizeSheet(i.sheet)
    return { kind: 'song', id: uid(), name: text(i.name), key: text(i.key), parts, ...(sheet ? { sheet } : {}) }
  }
  return null
}

/**
 * Rebuilds a checklist read out of a file. Anything unknown is dropped,
 * missing text becomes '', and every id is fresh, so a damaged or hand-edited
 * file can't break the reducer or the renderer.
 */
export function normalizeChecklist(x: unknown): Checklist | null {
  const c = record(x)
  if (!c || !Array.isArray(c.sets)) return null
  const sets = c.sets
    .map(record)
    .filter(present)
    .map((s) => ({ id: uid(), title: text(s.title), items: list(s.items).map(normalizeItem).filter(present) }))
  const date = text(c.date)
  return {
    id: uid(),
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : nextSunday(),
    title: text(c.title),
    church: text(c.church),
    sets,
  }
}

/** Loose structural check for data coming back out of localStorage. */
export function isChecklist(x: unknown): x is Checklist {
  const c = x as Checklist
  return (
    !!c &&
    typeof c.id === 'string' &&
    typeof c.date === 'string' &&
    Array.isArray(c.sets) &&
    c.sets.every((s) => Array.isArray(s.items))
  )
}
