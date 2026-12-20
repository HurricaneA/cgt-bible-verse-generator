/*
 * Chord sheets on songs: the sheet a chordsheet PDF became (see
 * chordsheet-engine.ts), the MD's notes on its sections and lines, and the
 * sheet as Markdown, which the MD can edit directly.
 *
 * One model, two views. The song card edits the name, the key (which
 * transposes every chord) and one note per section; the Markdown edits all of
 * it. Both write the same song, so they can't drift apart.
 *
 * The Markdown is Sengine's song format (`## Section`, then lyric lines with
 * `[D]` anchors before the syllable a chord sounds on) plus notes. The song's
 * name and key stay on its card, so the editor holds the sections only:
 *
 *   ## Intro
 *   > Pads only               a section note: right under the heading
 *   [E] [B] [A]
 *
 *   ## 1
 *   [E]என் இயேசு ராஜாவுக்[B]கே
 *   > hold here               a line note: after the line it belongs to
 *
 * Lines are read and written by Sengine's own parseLine/serializeLine, so a
 * chord lands on the same syllable here as in Sengine.
 */

import { parseLine, serializeLine } from '../vendor/sengine/core/song/line.ts'
import { hasChord, isChordRowToken, isChordToken } from '../vendor/sengine/core/chords/chord.ts'
import { semitonesBetween, spellingForKey, transposeChord } from '../vendor/sengine/core/chords/transpose.ts'
import {
  PARTS,
  newPart,
  newSong,
  uid,
  type Checklist,
  type Part,
  type PartType,
  type Song,
} from './checklist'
import type { ImportedSheet } from './chordsheet-engine'

export interface ChordAnchor {
  /** Offset into the line's text, in UTF-16 code units; text.length means after the last character. */
  offset: number
  chord: string
}

export interface SheetLine {
  /** Lyric text; '' for a chord-only line (intro, interlude). */
  text: string
  chords: ChordAnchor[]
  /** The MD's note on this line, shown to its right. */
  note?: string
}

export interface SheetSection {
  id: string
  /** Intro, 1, Chorus, Verse 2… or '' for lines before the first heading. */
  name: string
  /** The MD's note on the section: the song card's field for it. */
  note: string
  lines: SheetLine[]
}

/** A song's chord sheet. Its title and key are the song's name and key. */
export interface ChordSheet {
  /** The PDF it was read from. */
  source: string
  /** The Tamil title printed on the sheet. */
  titleTamil?: string
  /** What the converter couldn't read; shown until the MD dismisses it. */
  review?: string
  sections: SheetSection[]
}

/* ---- from the converter -------------------------------------------------- */

export function sheetFromImport(imported: ImportedSheet, source: string): ChordSheet {
  const sections = imported.sections.map((s) => ({
    id: uid(),
    name: s.name,
    note: '',
    lines: s.lines.map((l) => ({ text: l.text, chords: l.chords.map((c) => ({ ...c })) })),
  }))
  return {
    source,
    ...(imported.titleTamil ? { titleTamil: imported.titleTamil } : {}),
    ...(imported.review ? { review: imported.review } : {}),
    sections: nameSections(sections, [imported.title, imported.titleTamil ?? '']),
  }
}

/* ---- section kinds ------------------------------------------------------- */

/** What a section can be, in the words Sengine reads off a printed sheet. */
export const SECTION_KINDS = [
  'Verse',
  'Chorus',
  'Pre-Chorus',
  'Bridge',
  'Intro',
  'Interlude',
  'Instrumental',
  'Tag',
  'Ending',
  'Outro',
] as const

/** Kinds a sheet can have several different ones of, so they're numbered. */
const NUMBERED_KINDS = new Set(['Verse', 'Bridge'])

const KIND_BY_WORD: Record<string, string> = {
  ...Object.fromEntries(SECTION_KINDS.map((k) => [k.toLowerCase().replace('-', ''), k])),
  music: 'Interlude',
  coda: 'Ending',
}

/** "Verse 2" → { kind: Verse, n: 2 }; "1" → a numbered block; anything else is its own kind. */
function splitName(name: string): { kind: string; n?: number } {
  const t = name.trim()
  if (/^\d+$/.test(t)) return { kind: 'Verse', n: Number(t) }
  const m = /^(.*?)\s*(\d+)?$/.exec(t)!
  const kind = KIND_BY_WORD[m[1].toLowerCase().replace(/[\s-]+/g, '')]
  return kind ? { kind, ...(m[2] ? { n: Number(m[2]) } : {}) } : { kind: t }
}

/** The kind a section is, for the card's picker: Chorus, Verse… or its own name. */
export function sectionKind(name: string): string {
  return splitName(name).kind
}

const squash = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')
const sung = (s: SheetSection) => s.lines.filter((l) => l.text.trim()).map((l) => l.text)
const lyrics = (s: SheetSection) => squash(sung(s).join(' '))

/** Edits from a to b (Levenshtein), for short strings. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

/**
 * Whether a block opens with the song's title. The title may run over the
 * first line, may be spelt a letter differently, and has to be most of the
 * line: "Above All" doesn't make "Above all powers, above all kings" a chorus.
 */
function opensWithTitle(s: SheetSection, titles: string[]): boolean {
  const [first = '', second = ''] = sung(s)
  const line = squash(first)
  const opening = squash(`${first} ${second}`)
  return titles.some((t) => {
    const head = opening.slice(0, t.length)
    return head.length === t.length && t.length >= line.length * 0.45 && distance(head, t) <= Math.floor(t.length / 10)
  })
}

/** "Intro-E C#m" on a lyric line: a marker the converter couldn't split from its chords. */
const STUCK_MARKER = /^\s*(intro|interlude|instrumental|music|ending|outro)\s*[-–:]/i

/**
 * Most chordsheet PDFs don't print section names, so the converter numbers
 * the blocks: 1, 2, 3. Name them as the band says them. The chorus is the
 * block that opens with the song's title (Tamil songs are named after their
 * pallavi, and most English ones after their chorus), or else a block printed
 * twice. The other numbered blocks are verses. A sheet that prints its own
 * Chorus gets no other. The MD can change any of it on the card.
 */
export function nameSections(sections: SheetSection[], titles: string[]): SheetSection[] {
  const numbered = sections.filter((s) => /^\d+$/.test(s.name.trim()) && s.lines.some((l) => l.text.trim()))
  const chorus = new Set<string>()
  const printedChorus = sections.some((s) => sectionKind(s.name) === 'Chorus')
  if (!printedChorus && numbered.length > 1) {
    const names = titles.map(squash).filter((t) => t.length >= 4)
    for (const s of numbered) if (opensWithTitle(s, names)) chorus.add(s.id)
    if (!chorus.size) {
      const bodies = numbered.map(lyrics)
      numbered.forEach((s, i) => {
        if (bodies[i] && bodies.indexOf(bodies[i]) !== bodies.lastIndexOf(bodies[i])) chorus.add(s.id)
      })
    }
  }
  const named = sections.map((s) => {
    if (!/^\d+$/.test(s.name.trim())) return s
    if (chorus.has(s.id)) return { ...s, name: 'Chorus' }
    const stuck = STUCK_MARKER.exec(s.lines.find((l) => l.text.trim())?.text ?? '')
    if (stuck) return { ...s, name: KIND_BY_WORD[stuck[1].toLowerCase()] }
    return { ...s, name: 'Verse' }
  })
  const bare = new Set(sections.filter((s) => /^\d+$/.test(s.name.trim())).map((s) => s.id))
  return numberSections(named, (s) => bare.has(s.id))
}

/**
 * Numbers verses and bridges: Verse 1, Verse 2… in sheet order, or a lone one
 * left plain. Runs for a kind only when one of its `changed` sections needs a
 * number, or for the kinds in `tidy`. If the kind's other sections count
 * upwards, they all close up in order. If they don't (Verse 1 sung again
 * after Verse 3), the sheet numbers them by hand: they keep their numbers and
 * a changed one takes the next free number.
 */
function numberSections(
  sections: SheetSection[],
  changed: (s: SheetSection) => boolean,
  tidy: string[] = [],
): SheetSection[] {
  const out = sections.slice()
  for (const kind of NUMBERED_KINDS) {
    // Added sections name what they repeat; they aren't verses of their own.
    const all = out
      .map((s, i) => ({ s, i, ...splitName(s.name) }))
      .filter((x) => x.kind === kind && !isAdded(x.s))
    if (!all.some((x) => changed(x.s)) && !tidy.includes(kind)) continue
    const others = all.filter((x) => !changed(x.s)).map((x) => x.n ?? 0)
    const counting = others.every((n, k) => k === 0 || n > others[k - 1])
    if (counting) {
      all.forEach((x, k) => {
        out[x.i] = { ...x.s, name: all.length > 1 ? `${kind} ${k + 1}` : kind }
      })
    } else {
      let next = Math.max(0, ...others)
      for (const x of all) if (changed(x.s)) out[x.i] = { ...x.s, name: `${kind} ${++next}` }
    }
  }
  return out
}

/**
 * A section made another kind on the card: Verse 2 → Chorus, and the verses
 * after it close up. An added section just takes the name: what it repeats
 * ("Verse 1") or the cue it is ("Interlude"). Repeats keep pointing at the
 * section they repeat when its name changes.
 */
export function setSectionKind(sheet: ChordSheet, sectionId: string, kind: string): ChordSheet {
  const before = sheet.sections.find((s) => s.id === sectionId)
  if (!before) return sheet
  if (isAdded(before)) {
    if (before.name === kind) return sheet
    return { ...sheet, sections: sheet.sections.map((s) => (s.id === sectionId ? { ...s, name: kind } : s)) }
  }
  if (sectionKind(before.name) === kind) return sheet
  const targets = new Map(
    sheet.sections.flatMap((s, i) => {
      const of = isAdded(s) ? repeatOf(sheet.sections, i) : undefined
      return of ? [[s.id, of.id] as const] : []
    }),
  )
  const renamed = sheet.sections.map((s) => (s.id === sectionId ? { ...s, name: kind } : s))
  // It joins one kind and leaves a gap in another: number it, and close the gap up.
  const numbered = numberSections(renamed, (s) => s.id === sectionId, [sectionKind(before.name)])
  const names = new Map(numbered.map((s) => [s.id, s.name]))
  return {
    ...sheet,
    sections: numbered.map((s) => {
      const target = targets.get(s.id)
      return target ? { ...s, name: names.get(target)! } : s
    }),
  }
}

/* ---- sections added on the card -------------------------------------------- */

/**
 * A section added on the card: a heading with no lines of its own. Named like
 * a section of the sheet, it's that section sung again ("Chorus", printed "As
 * above"). Otherwise it's a cue between sections: an Interlude, a Tag, a Note.
 * In the Markdown it's a heading with only a note under it.
 */
export const isAdded = (s: SheetSection) => s.lines.length === 0

/** Cues a song can be given between its sections. "Note" prints just the note. */
export const CUE_KINDS = ['Intro', 'Interlude', 'Instrumental', 'Tag', 'Note'] as const

/** The section with lines that an added one repeats: the nearest before it, or else after. */
export function repeatOf(sections: SheetSection[], index: number): SheetSection | undefined {
  const added = sections[index]
  const name = added?.name.trim().toLowerCase()
  if (!added || !isAdded(added) || !name) return undefined
  const same = (s: SheetSection) => !isAdded(s) && s.name.trim().toLowerCase() === name
  return sections.slice(0, index).reverse().find(same) ?? sections.slice(index + 1).find(same)
}

/** Whether what a repeat repeats comes before it ("As above") or after ("As below"). */
export function repeatsAbove(sections: SheetSection[], index: number): boolean {
  const of = repeatOf(sections, index)
  return !!of && sections.indexOf(of) < index
}

/** Names that can be sung again: the sheet's sections with lines, each once, in order. */
export function repeatableNames(sheet: ChordSheet): string[] {
  const seen = new Set<string>()
  return sheet.sections
    .filter((s) => !isAdded(s) && s.name.trim())
    .map((s) => s.name.trim())
    .filter((n) => !seen.has(n.toLowerCase()) && !!seen.add(n.toLowerCase()))
}

/** How the card and the checklist name a section: "Chorus again" for a repeat. */
export function sectionTitle(sections: SheetSection[], index: number): string {
  const s = sections[index]
  if (!s) return ''
  return repeatOf(sections, index) ? `${sectionLabel(s.name)} again` : sectionLabel(s.name)
}

export function newSection(name = ''): SheetSection {
  return { id: uid(), name, note: '', lines: [] }
}

/* ---- sections and parts --------------------------------------------------- */

/** The song parts a sheet's sections stand in for. Ending, transition and the rest stay parts. */
export const SECTION_PARTS: ReadonlySet<PartType> = new Set<PartType>([
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'interlude',
])

/** The part a section is: Intro → intro, "1" or "Verse 2" → verse, and so on; anything else is a note. */
export function sectionPartType(name: string): PartType {
  const n = name.trim().toLowerCase()
  if (/^intro/.test(n)) return 'intro'
  if (/^\d+$/.test(n) || /^verse\b/.test(n)) return 'verse'
  if (/^pre[\s-]*chorus/.test(n)) return 'prechorus'
  if (/^chorus/.test(n)) return 'chorus'
  if (/^bridge/.test(n)) return 'bridge'
  if (/^(interlude|instrumental)/.test(n)) return 'interlude'
  return 'note'
}

/** How a section is named on the card: "Verse 1" for a bare "1", else as the sheet has it. */
export function sectionLabel(name: string): string {
  const n = name.trim()
  if (!n) return 'Lines'
  return /^\d+$/.test(n) ? `Verse ${n}` : n
}

/** The chords of a chord-only Intro, in the song's key, for the card and the checklist. */
export function introChords(sheet: ChordSheet): string[] {
  const intro = sheet.sections.find((s) => !isAdded(s) && sectionPartType(s.name) === 'intro')
  if (!intro) return []
  return intro.lines.filter((l) => l.text === '').flatMap((l) => l.chords.map((c) => c.chord))
}

/**
 * A sheet given to a song. The song keeps a name it already has; an empty one
 * takes the sheet's title. A song already in a key has the sheet transposed
 * into it; one without takes the sheet's key. Notes already written for the
 * intro, verses, chorus… move onto the first matching section, and empty
 * placeholders for parts the sheet has are dropped. Everything else stays.
 */
export function attachSheet(song: Song, sheet: ChordSheet, title: string, sheetKey: string): Song {
  const key = song.key || sheetKey
  let next = transpose(sheet, sheetKey, key)
  const claimed = new Set<string>()
  const sections = next.sections.map((s) => ({ ...s }))
  const parts: Part[] = []
  for (const part of song.parts) {
    if (!SECTION_PARTS.has(part.type)) {
      parts.push(part)
      continue
    }
    const match = sections.find(
      (s) => !claimed.has(s.id) && !isAdded(s) && !s.note.trim() && sectionPartType(s.name) === part.type,
    )
    if (!match) {
      parts.push(part)
      continue
    }
    claimed.add(match.id)
    if (part.text.trim()) match.note = part.text
  }
  next = { ...next, sections }
  return { ...song, name: song.name.trim() ? song.name : title, key, parts, sheet: next, collapsed: false }
}

/**
 * The sheet taken off a song, keeping every note: each section's note (and
 * its line notes) becomes a part, named for the section where the part's own
 * name wouldn't say which ("Verse 2: Full band").
 */
export function detachSheet(song: Song): Song {
  const sheet = song.sheet
  if (!sheet) return song
  const fromSheet: Part[] = []
  sheet.sections.forEach((s, i) => {
    const notes = [s.note, ...s.lines.map((l) => l.note ?? '')].map((n) => n.trim()).filter(Boolean)
    if (!notes.length) return
    const type = sectionPartType(s.name)
    const label = PARTS[type].label
    const title = sectionTitle(sheet.sections, i)
    // "Verse 2: Full band" and "Chorus again: Twice" say which; a plain "Chorus" part already does.
    const named = type === 'note' || title.toLowerCase() !== label.toLowerCase()
    const part = newPart(type)
    part.text = `${named && s.name.trim() ? `${title}: ` : ''}${notes.join('\n')}`
    fromSheet.push(part)
  })
  const { sheet: _drop, ...rest } = song
  void _drop
  return { ...rest, parts: [...fromSheet, ...song.parts] }
}

/* ---- keys ------------------------------------------------------------------ */

/** Every chord moved from one key to another, spelled the way the new key is written. */
export function transpose(sheet: ChordSheet, from: string, to: string): ChordSheet {
  if (!from || !to || from === to) return sheet
  const semitones = semitonesBetween(from, to)
  const spelling = spellingForKey(to)
  return {
    ...sheet,
    sections: sheet.sections.map((s) => ({
      ...s,
      lines: s.lines.map((l) => ({
        ...l,
        chords: l.chords.map((c) => ({ ...c, chord: transposeChord(c.chord, semitones, spelling) })),
      })),
    })),
  }
}

/** A song whose key changed in the form: the sheet follows, chord by chord. */
export function rekey(song: Song, key: string): Song {
  if (!song.sheet) return { ...song, key }
  return { ...song, key, sheet: transpose(song.sheet, song.key, key) }
}

/* ---- the body as Markdown ----------------------------------------------------- */

/** `## Chorus`; a bare `##` is a section not named yet. */
const HEADING_RE = /^##(?:[ \t]+(.*?))?[ \t]*$/

/** A lyric that would read as a heading or a note keeps its first character with a backslash. */
const escLyric = (s: string) => (/^(>|#|\\)/.test(s) ? `\\${s}` : s)
const unescLyric = (s: string) => (/^\\(>|#|\\)/.test(s) ? s.slice(1) : s)

function noteLines(note: string | undefined): string[] {
  const text = (note ?? '').replace(/\r\n?/g, '\n').trimEnd()
  if (!text.trim()) return []
  return text.split('\n').map((l) => (l.trim() ? `> ${l.trimEnd()}` : '>'))
}

/** The sections as Markdown: headings, notes, lines. */
export function sheetBody(sheet: ChordSheet): string {
  const out: string[] = []
  for (const s of sheet.sections) {
    const after = out.length > 0
    if (after) out.push('')
    if (s.name.trim()) out.push(`## ${s.name.trim()}`)
    // Not named yet, after another section: a bare heading keeps it apart.
    // (Only the lines before the first heading can do without one.)
    else if (after && (s.lines.length || s.note.trim())) out.push('##')
    out.push(...noteLines(s.note))
    for (const l of s.lines) {
      out.push(escLyric(serializeLine({ text: l.text, chords: l.chords })))
      out.push(...noteLines(l.note))
    }
  }
  return out.join('\n')
}

/**
 * Sections read back from Markdown. Forgiving: every line is something (a
 * heading, a note or a lyric), so nothing typed is ever thrown away. Ids are
 * kept from `previous`, so the song card's rows stay put while the Markdown is
 * typed in: the same place and name first, then the same name (a section
 * added or taken out above it), then the same place (a heading being
 * renamed). A section never takes an id another already has.
 */
export function parseSheetBody(text: string, previous: SheetSection[] = []): SheetSection[] {
  const sections: { name: string; note: string; lines: SheetLine[] }[] = []
  let current: (typeof sections)[number] | null = null
  // What a `>` line belongs to: the section under its heading, or the line above.
  let target: { note?: string } | null = null
  const section = (name: string) => {
    current = { name, note: '', lines: [] }
    sections.push(current)
    target = current
    return current
  }
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const heading = HEADING_RE.exec(raw)
    if (heading) {
      section((heading[1] ?? '').trim())
      continue
    }
    if (!raw.trim()) continue
    const note = /^>[ \t]?(.*)$/.exec(raw)
    if (note) {
      const into: { note?: string } = target ?? section('')
      into.note = into.note ? `${into.note}\n${note[1].trimEnd()}` : note[1].trimEnd()
      target = into
      continue
    }
    const at: { lines: SheetLine[] } = current ?? section('')
    const parsed = parseLine(unescLyric(raw))
    const line: SheetLine = { text: parsed.text, chords: parsed.chords.map((c) => ({ ...c })) }
    at.lines.push(line)
    target = line
  }
  const ids: (string | undefined)[] = sections.map(() => undefined)
  const used = new Set<string>()
  const take = (i: number, p: SheetSection | undefined) => {
    if (!p || used.has(p.id)) return
    ids[i] = p.id
    used.add(p.id)
  }
  sections.forEach((s, i) => {
    if (previous[i]?.name === s.name) take(i, previous[i])
  })
  sections.forEach((s, i) => {
    if (!ids[i]) take(i, previous.find((p) => p.name === s.name && !used.has(p.id)))
  })
  sections.forEach((_, i) => {
    if (!ids[i]) take(i, previous[i])
  })
  return sections.map((s, i) => {
    const lines = s.lines.map((l) => (l.note?.trim() ? l : { text: l.text, chords: l.chords }))
    return { id: ids[i] ?? uid(), name: s.name, note: s.note.trim() ? s.note : '', lines }
  })
}

/* ---- frontmatter, in the checklist file's fenced block ------------------------ */

const FRONTMATTER_RE = /^\uFEFF?---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/

function frontValue(raw: string): string {
  const v = raw.trim()
  if (v.startsWith('"')) {
    try {
      const parsed = JSON.parse(v)
      if (typeof parsed === 'string') return parsed
    } catch {
      /* not JSON after all: use it as written */
    }
  }
  return v.replace(/^'(.*)'$/, '$1')
}

function readFront(text: string): { meta: Map<string, string> | null; body: string } {
  const normal = text.replace(/\r\n?/g, '\n')
  const m = FRONTMATTER_RE.exec(normal)
  if (!m) return { meta: null, body: normal }
  const meta = new Map<string, string>()
  for (const line of m[1].split('\n')) {
    const kv = /^\s*([\w-]+)\s*:(.*)$/.exec(line)
    if (kv) meta.set(kv[1].toLowerCase(), frontValue(kv[2]))
  }
  return { meta, body: normal.slice(m[0].length) }
}

/* ---- the editor's text -------------------------------------------------------- */

/** The song's sheet as the MD edits it: its sections. The name and key are on the card. */
export function sheetToEditorText(song: Song): string {
  return song.sheet ? `${sheetBody(song.sheet)}\n` : ''
}

/** The MD's Markdown back into the sheet. Nothing is transposed: the key on the card does that. */
export function editorTextToSheet(text: string, previous: ChordSheet): ChordSheet {
  return { ...previous, sections: parseSheetBody(text, previous.sections) }
}

/**
 * Where each section sits in the editor's text, in the order the text is
 * parsed into sections (so index i is the sheet's section i): from its
 * heading, or its first line before any heading, to the end of its last
 * non-blank line.
 */
export function sectionRanges(text: string): { start: number; end: number }[] {
  let at = 0
  const ranges: { start: number; end: number }[] = []
  for (const line of text.split('\n')) {
    const end = at + line.length
    if (HEADING_RE.test(line.replace(/\r$/, ''))) ranges.push({ start: at, end })
    else if (line.trim()) {
      if (!ranges.length) ranges.push({ start: at, end })
      else ranges[ranges.length - 1].end = end
    }
    at = end + 1
  }
  return ranges
}

/** The section the caret is in: the last that starts on or before its line, or -1 above the first. */
export function sectionIndexAt(text: string, caret: number): number {
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1
  const ranges = sectionRanges(text)
  let index = -1
  for (let i = 0; i < ranges.length && ranges[i].start <= lineStart; i++) index = i
  return index
}

/** A stretch of one line of the editor's text, and what it is, for the colours behind it. */
export interface EditorRun {
  kind?: 'chord' | 'heading' | 'note' | 'esc'
  text: string
}

const ANCHOR_RE = /\[([^[\]\s]+)\]/g

/**
 * One line of the editor's text in runs, read the way parseSheetBody and
 * Sengine's parseLine read it: a heading, a note, or a lyric whose chords
 * stand out (`[x2]` in a lyric isn't a chord, so it stays plain).
 */
export function editorLineRuns(line: string): EditorRun[] {
  if (HEADING_RE.test(line)) return [{ kind: 'heading', text: line }]
  if (line.startsWith('>')) return [{ kind: 'note', text: line }]
  const runs: EditorRun[] = []
  const escaped = /^\\(>|#|\\)/.test(line)
  if (escaped) runs.push({ kind: 'esc', text: '\\' })
  const body = escaped ? line.slice(1) : line
  const anchors = [...body.matchAll(ANCHOR_RE)]
  if (!anchors.length) {
    const bare = body.trim().split(/\s+/)
    const chordRow = body.trim() !== '' && bare.every(isChordRowToken) && bare.some(hasChord)
    runs.push(chordRow ? { kind: 'chord', text: body } : { text: body })
    return runs
  }
  const chordRow = body.replace(ANCHOR_RE, '').trim() === '' && anchors.every((m) => isChordRowToken(m[1]))
  let last = 0
  for (const m of anchors) {
    if (!chordRow && !isChordToken(m[1])) continue
    if (m.index! > last) runs.push({ text: body.slice(last, m.index) })
    runs.push({ kind: 'chord', text: m[0] })
    last = m.index! + m[0].length
  }
  if (last < body.length) runs.push({ text: body.slice(last) })
  return runs
}

/** True when two sheets say the same thing, ids aside. */
export function sameSheet(a: ChordSheet | undefined, b: ChordSheet | undefined): boolean {
  if (!a || !b) return a === b
  return (
    a.source === b.source &&
    a.titleTamil === b.titleTamil &&
    a.review === b.review &&
    sheetBody(a) === sheetBody(b)
  )
}

/* ---- inside the checklist's Markdown file ---------------------------------------- */

export const SHEET_FENCE_INFO = 'chordsheet'

/**
 * The sheet as a fenced block under its song in the checklist's file. The
 * title and key aren't repeated: the song's heading and Key line hold them.
 * The fence is longer than any run of backticks inside, so it always closes
 * where it should.
 */
export function sheetBlock(sheet: ChordSheet): string[] {
  const front = ['---', `source: ${JSON.stringify(sheet.source)}`]
  if (sheet.titleTamil) front.push(`titleTamil: ${JSON.stringify(sheet.titleTamil)}`)
  if (sheet.review) front.push(`review: ${JSON.stringify(sheet.review)}`)
  front.push('---')
  const body = sheetBody(sheet)
  const longest = Math.max(0, ...[...`${body}\n${front.join('\n')}`.matchAll(/`+/g)].map((m) => m[0].length))
  const fence = '`'.repeat(Math.max(3, longest + 1))
  return [`${fence}${SHEET_FENCE_INFO}`, ...front, '', ...(body ? body.split('\n') : []), fence]
}

/** A fenced block's content back into a sheet. */
export function sheetFromBlock(content: string): ChordSheet {
  const { meta, body } = readFront(content)
  const sheet: ChordSheet = { source: meta?.get('source') ?? '', sections: parseSheetBody(body) }
  const titleTamil = meta?.get('titletamil')
  const review = meta?.get('review')
  if (titleTamil) sheet.titleTamil = titleTamil
  if (review) sheet.review = review
  return sheet
}

/* ---- data from a file ------------------------------------------------------------- */

type Loose = Record<string, unknown>
const record = (x: unknown): Loose | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Loose) : null
const str = (x: unknown) => (typeof x === 'string' ? x : '')

/** A sheet out of saved JSON, rebuilt so a damaged file can't break the page. */
export function normalizeSheet(x: unknown): ChordSheet | undefined {
  const s = record(x)
  if (!s || !Array.isArray(s.sections)) return undefined
  const sections: SheetSection[] = s.sections.map(record).filter(Boolean).map((sec) => {
    const lines: SheetLine[] = (Array.isArray(sec!.lines) ? sec!.lines : [])
      .map(record)
      .filter(Boolean)
      .map((l) => {
        const text = str(l!.text)
        const chords = (Array.isArray(l!.chords) ? l!.chords : [])
          .map(record)
          .filter((c): c is Loose => !!c && typeof c.chord === 'string' && c.chord !== '')
          .map((c) => ({
            chord: c.chord as string,
            offset: Math.max(0, Math.min(text.length, Number.isFinite(c.offset) ? Math.round(c.offset as number) : 0)),
          }))
        const line: SheetLine = { text, chords }
        if (str(l!.note).trim()) line.note = str(l!.note)
        return line
      })
    return { id: uid(), name: str(sec!.name), note: str(sec!.note), lines }
  })
  const sheet: ChordSheet = { source: str(s.source), sections }
  if (str(s.titleTamil)) sheet.titleTamil = str(s.titleTamil)
  if (str(s.review)) sheet.review = str(s.review)
  return sheet
}

/** A copy with fresh section ids, for Duplicate. */
export function cloneSheet(sheet: ChordSheet): ChordSheet {
  return {
    ...sheet,
    sections: sheet.sections.map((s) => ({
      ...s,
      id: uid(),
      lines: s.lines.map((l) => ({ ...l, chords: l.chords.map((c) => ({ ...c })) })),
    })),
  }
}

/* ---- for the checklist page and WhatsApp ----------------------------------------- */

export interface SectionSummary {
  label: string
  /** The intro's chords, when it's chords alone. */
  chords: string[]
  /** The section's note, then its line notes, one per line. */
  text: string
}

/**
 * What the band's one-page checklist says about a sheet: each section the MD
 * wrote something for, in sheet order, and the intro's chords. Sections with
 * nothing to say are left out, as parts with nothing in them would be.
 */
export function sectionSummaries(song: Song): SectionSummary[] {
  const out: SectionSummary[] = []
  const sections = song.sheet?.sections ?? []
  sections.forEach((s, i) => {
    const notes = [s.note, ...s.lines.map((l) => l.note ?? '')].map((n) => n.trim()).filter(Boolean)
    const isIntro = sectionPartType(s.name) === 'intro'
    const chords = isIntro ? s.lines.filter((l) => l.text === '').flatMap((l) => l.chords.map((c) => c.chord)) : []
    if (!notes.length && !chords.length) return
    out.push({ label: sectionTitle(sections, i), chords, text: notes.join('\n') })
  })
  return out
}

/* ---- sheets picked when a checklist is made ------------------------------------- */

export interface PickedSheet {
  imported: ImportedSheet
  /** The PDF's file name. */
  source: string
}

/**
 * Sheets picked at setup, in the order the MD put them: the first goes to the
 * first song, the second to the next, through the running order. A song that
 * already has a name or a sheet is passed over. Sheets beyond the last empty
 * song become new songs after the last one filled, ahead of the set's closing
 * cues, starting with `songParts` like any new song.
 */
export function placeSheets(c: Checklist, picked: PickedSheet[], songParts: PartType[] = []): Checklist {
  type Slot = { set: number; index: number }
  const sets = c.sets.map((s) => ({ ...s, items: s.items.slice() }))
  let at: Slot | null = null
  /** The next empty song after the last one filled. */
  const nextSlot = (after: Slot | null): Slot | null => {
    for (let si = 0; si < sets.length; si++) {
      const items = sets[si].items
      for (let ii = 0; ii < items.length; ii++) {
        const item = items[ii]
        if (item.kind !== 'song' || item.name.trim() || item.sheet) continue
        // Never before the last one filled, so the order doesn't double back.
        if (after && (si < after.set || (si === after.set && ii <= after.index))) continue
        return { set: si, index: ii }
      }
    }
    return null
  }
  for (const { imported, source } of picked) {
    let slot: Slot | null = nextSlot(at)
    if (!slot) {
      // A new song after the last one filled, or after the first set's last song.
      const setIndex: number = at ? at.set : Math.max(0, sets.findIndex((s) => s.items.some((i) => i.kind === 'song')))
      const items = sets[setIndex].items
      const after: number = at ? at.index : items.map((i) => i.kind).lastIndexOf('song')
      items.splice(after + 1, 0, newSong(songParts))
      slot = { set: setIndex, index: after + 1 }
    }
    const song = sets[slot.set].items[slot.index] as Song
    sets[slot.set].items[slot.index] = attachSheet(song, sheetFromImport(imported, source), imported.title, imported.key)
    at = slot
  }
  return { ...c, sets }
}
