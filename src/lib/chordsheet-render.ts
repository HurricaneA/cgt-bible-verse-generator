/*
 * Draws a song's chord sheet for the band: chords over the syllables they
 * sound on, in the song's key, and the MD's notes beside the lines they belong
 * to. A4 pages for the PDF (the same page size as the checklist, so the two
 * join into one file), or one tall phone-width image.
 *
 * The layout follows Sengine's sheet (apps/web/src/features/share/paintSheet.ts):
 * section names hang in a left column, each line is a row of chords over a row
 * of lyrics, lines wrap between words, and a section keeps its name with its
 * first line on a page. On A4 the notes get a column on the right, which only
 * exists when the sheet has notes; on a phone they sit in the flow, under what
 * they're about.
 *
 * Like the checklist, text is drawn as text at the output scale, so the
 * preview on screen and the exported file are the same drawing.
 */

import { isTamil, longDate, type Song } from './checklist'
import { A4_PX, C, FOOT_SIZE, font, type PageRun, type SheetFormat, type SheetLayout } from './checklist-render'
import {
  isAdded,
  repeatOf,
  repeatsAbove,
  sectionKind,
  sectionLabel,
  type SheetLine,
  type SheetSection,
} from './chordsheet'

interface Spec {
  width: number
  /** Fixed for A4; phone images are as tall as their content. */
  pageHeight: number | null
  padX: number
  padTop: number
  padBottom: number
  /** The left column the section names hang in; 0 puts each name over its section. */
  col: number
  /** The right column for notes; 0 keeps notes in the flow. */
  notes: number
  size: number
}

const SPECS: Record<SheetFormat, Spec> = {
  a4: { ...A4_PX, pageHeight: A4_PX.height, padX: 56, padTop: 52, padBottom: 64, col: 72, notes: 168, size: 14.5 },
  phone: { width: 400, pageHeight: null, padX: 18, padTop: 24, padBottom: 28, col: 0, notes: 0, size: 14.5 },
}

const PHONE_MAX_CONTENT = 4400
const NOTES_GAP = 18
const COL_GAP = 12
/** Section names are set in small capitals: tracked capitals, like the checklist's part names. */
const LABEL_SIZE = 10.5
const LABEL_TRACK = Math.round(LABEL_SIZE * 0.08 * 100) / 100

/* ---- measuring ------------------------------------------------------------- */

/** Letter spacing on a canvas, where the browser has it. */
function setTracking(ctx: CanvasRenderingContext2D, px: number) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = `${px}px`
}

let measurer: CanvasRenderingContext2D | null = null
const widths = new Map<string, number>()

function measure(text: string, f: string): number {
  if (!text) return 0
  const key = `${f}\n${text}`
  let w = widths.get(key)
  if (w === undefined) {
    measurer ??= document.createElement('canvas').getContext('2d')!
    measurer.font = f
    w = measurer.measureText(text).width
    widths.set(key, w)
  }
  return w
}

/**
 * Fills runs no longer than `limit`, in order; something longer than the limit
 * gets a run alone. `extent` is how far an item reaches, when that's further
 * than the space it takes (a margin note hanging past its line).
 */
function pack<T extends { size: number; gap: number; extent?: number }>(items: T[], limit: number) {
  const runs: { item: T; at: number }[][] = []
  let run: { item: T; at: number }[] = []
  let end = 0
  for (const item of items) {
    let at = run.length ? end + item.gap : 0
    if (run.length && at + Math.max(item.size, item.extent ?? 0) > limit) {
      runs.push(run)
      run = []
      at = 0
    }
    run.push({ item, at })
    end = at + item.size
  }
  if (run.length) runs.push(run)
  return runs
}

/** Text broken between words (and inside a word too long for the line), keeping typed line breaks. */
function wrap(text: string, f: string, width: number): string[] {
  const out: string[] = []
  for (const para of text.replace(/\r/g, '').split('\n')) {
    const words = para.split(/[ \t]+/).filter(Boolean).map((w) => ({ w, size: measure(w, f), gap: measure(' ', f) }))
    if (!words.length) continue
    for (const run of pack(words, width)) out.push(run.map((r) => r.item.w).join(' '))
  }
  return out
}

/* ---- marks and blocks ------------------------------------------------------ */

type Mark =
  | {
      kind: 'text'
      text: string
      x: number
      y: number
      font: string
      color: string
      align?: CanvasTextAlign
      /** Letter spacing, in px. */
      track?: number
    }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; color: string }

/** What a page never splits. Marks are placed from its top. */
interface Block {
  size: number
  gap: number
  /** How far its margin note reaches, when past its rows. */
  extent?: number
  marks: Mark[]
}

interface Metrics {
  spec: Spec
  left: number
  measure: number
  notesX: number
  notesW: number
  chordRow: number
  lyricRow: number
  lineGap: number
  sectionGap: number
  chordGap: number
  fonts: { chord: string; lyric: string; label: string; note: string; title: string; subtitle: string; meta: string }
  noteSize: number
  noteLeading: number
}

function metricsFor(spec: Spec, hasNotes: boolean): Metrics {
  const s = spec.size
  const content = spec.width - spec.padX * 2
  const notesW = hasNotes ? spec.notes : 0
  const left = spec.padX + (spec.col ? spec.col + COL_GAP : 0)
  return {
    spec,
    left,
    measure: spec.width - spec.padX - left - (notesW ? notesW + NOTES_GAP : 0),
    notesX: spec.padX + content - notesW,
    notesW,
    chordRow: Math.round(s * 1.3),
    lyricRow: Math.round(s * 1.75),
    lineGap: Math.round(s * 0.35),
    sectionGap: Math.round(s * 1.5),
    chordGap: Math.round(s * 0.45),
    fonts: {
      chord: font(700, s - 0.5),
      lyric: font(400, s),
      label: font(700, LABEL_SIZE),
      note: font(400, 12.5, true),
      title: font(700, spec.col ? 24 : 21),
      subtitle: font(400, 14),
      meta: font(600, 12.5),
    },
    noteSize: 12.5,
    noteLeading: 17,
  }
}

const text = (t: string, x: number, y: number, f: string, color: string, align?: CanvasTextAlign): Mark => ({
  kind: 'text',
  text: t,
  x,
  y,
  font: f,
  color,
  align,
})

/** A section's name, in small capitals. */
const label = (t: string, x: number, y: number, m: Metrics, align?: CanvasTextAlign): Mark => ({
  kind: 'text',
  text: t.toUpperCase(),
  x,
  y,
  font: m.fonts.label,
  color: C.ink,
  align,
  track: LABEL_TRACK,
})

/** A note: the MD's words in italic, set apart by their slant (and, on A4, by their column). */
function noteMarks(note: string, x: number, width: number, m: Metrics): { marks: Mark[]; height: number } {
  const lines = wrap(note, m.fonts.note, width)
  if (!lines.length) return { marks: [], height: 0 }
  const height = lines.length * m.noteLeading
  const marks = lines.map((l, i) => text(l, x, i * m.noteLeading + m.noteLeading / 2, m.fonts.note, C.ink))
  return { marks, height }
}

const shift = (marks: Mark[], dy: number): Mark[] => marks.map((mk) => ({ ...mk, y: mk.y + dy }))

/* ---- a line --------------------------------------------------------------- */

interface Piece {
  chord: string
  text: string
}

/** A lyric line cut into words, each a run of pieces that carry the chords anchored at their start. */
function words(line: SheetLine): { pieces: Piece[]; space: boolean }[] {
  const anchors = new Map<number, string[]>()
  for (const { offset, chord } of line.chords) {
    const at = Math.min(Math.max(offset, 0), line.text.length)
    anchors.set(at, [...(anchors.get(at) ?? []), chord])
  }
  const offsets = [...anchors.keys()].sort((a, b) => a - b)
  let next = 0
  const out: { pieces: Piece[]; space: boolean }[] = []
  let spaceBefore = false
  for (const match of line.text.matchAll(/\s+|\S+/g)) {
    const start = match.index
    const end = start + match[0].length
    if (/^\s/.test(match[0])) {
      // A chord over a space stands on its own, just before it.
      while (next < offsets.length && offsets[next] < end) {
        out.push({ pieces: [{ chord: anchors.get(offsets[next++])!.join(' '), text: '' }], space: spaceBefore })
        spaceBefore = false
      }
      spaceBefore = true
      continue
    }
    const pieces: Piece[] = []
    let cut = start
    let chord = ''
    while (next < offsets.length && offsets[next] < end) {
      const at = offsets[next++]
      if (at > cut) pieces.push({ chord, text: line.text.slice(cut, at) })
      cut = at
      chord = anchors.get(at)!.join(' ')
    }
    pieces.push({ chord, text: line.text.slice(cut, end) })
    out.push({ pieces, space: spaceBefore })
    spaceBefore = false
  }
  const trailing = offsets.slice(next).map((at) => ({ chord: anchors.get(at)!.join(' '), text: '' }))
  if (trailing.length) {
    const last = out[out.length - 1]
    if (last) last.pieces.push(...trailing)
    else out.push({ pieces: trailing, space: false })
  }
  return out
}

/** One line of the sheet: its rows, top to bottom, and how tall they are. */
function lineRows(line: SheetLine, m: Metrics): { marks: Mark[]; height: number } {
  const marks: Mark[] = []
  let y = 0
  if (line.text === '') {
    // An intro or interlude: chords alone, a gap apart.
    const cells = line.chords.map((c) => ({ c: c.chord, size: measure(c.chord, m.fonts.chord) + m.chordGap * 1.5, gap: 0 }))
    for (const run of pack(cells, m.measure)) {
      for (const { item, at } of run) marks.push(text(item.c, m.left + at, y + m.chordRow / 2, m.fonts.chord, C.ink))
      y += m.chordRow
    }
    return { marks, height: y }
  }
  if (!line.chords.length) {
    for (const row of wrap(line.text, m.fonts.lyric, m.measure)) {
      marks.push(text(row, m.left, y + m.lyricRow / 2, m.fonts.lyric, C.ink))
      y += m.lyricRow
    }
    return { marks, height: y }
  }
  const space = measure(' ', m.fonts.lyric)
  const items = words(line).map((w) => {
    let width = 0
    const placed = w.pieces.map((p) => {
      const at = width
      const chordW = p.chord ? measure(p.chord, m.fonts.chord) + m.chordGap : 0
      width += Math.max(chordW, measure(p.text, m.fonts.lyric))
      return { ...p, at }
    })
    return { placed, size: width, gap: w.space ? space : 0 }
  })
  for (const run of pack(items, m.measure)) {
    for (const { item, at } of run) {
      for (const p of item.placed) {
        const x = m.left + at + p.at
        if (p.chord) marks.push(text(p.chord, x, y + m.chordRow / 2, m.fonts.chord, C.ink))
        if (p.text) marks.push(text(p.text, x, y + m.chordRow + m.lyricRow / 2, m.fonts.lyric, C.ink))
      }
    }
    y += m.chordRow + m.lyricRow
  }
  return { marks, height: y }
}

/* ---- the sheet ------------------------------------------------------------- */

function titleBlock(song: Song, m: Metrics, meta: SheetMeta): Block {
  const marks: Mark[] = []
  const x = m.spec.padX
  const width = m.spec.width - m.spec.padX * 2
  let y = 0
  const titleSize = m.spec.col ? 24 : 21
  for (const row of wrap(song.name.trim() || 'Untitled song', m.fonts.title, width)) {
    const lead = Math.round(titleSize * (isTamil(row) ? 1.6 : 1.3))
    marks.push(text(row, x, y + lead / 2, m.fonts.title, C.ink))
    y += lead
  }
  const tamil = song.sheet?.titleTamil
  if (tamil && tamil !== song.name.trim()) {
    for (const row of wrap(tamil, m.fonts.subtitle, width)) {
      marks.push(text(row, x, y + 12, m.fonts.subtitle, C.muted))
      y += 24
    }
  }
  y += 6
  const key = song.key ? `Key ${song.key}` : 'No key set'
  marks.push(text(key, x, y + 9, m.fonts.meta, C.ink))
  const context = [meta.number ? `Song ${meta.number}` : '', meta.set, meta.date ? longDate(meta.date) : '']
    .filter(Boolean)
    .join(' · ')
  if (context) marks.push(text(`· ${context}`, x + measure(key, m.fonts.meta) + 5, y + 9, font(400, 12.5), C.muted))
  y += 18 + 14
  marks.push({ kind: 'rect', x, y, w: width, h: 1, color: C.ink })
  return { size: y + 1, gap: 0, marks }
}

function sheetBlocks(song: Song, m: Metrics, meta: SheetMeta): Block[] {
  const blocks: Block[] = [titleBlock(song, m, meta)]
  // On A4 the names hang in the left column, as in the checklist; on a phone each sits over its section.
  const inline = !m.spec.col
  const notesInline = m.notesW === 0
  let first = true
  // How far the last margin note still reaches below the top of the next block:
  // a note may hang past its line, and only the next note has to wait for it.
  let carry = 0
  const sections = song.sheet?.sections ?? []
  for (let si = 0; si < sections.length; si++) {
    const section = sections[si]
    if (isAdded(section)) {
      const block = addedBlock(sections, si, m, carry, first)
      if (!block) continue
      first = false
      blocks.push(block)
      carry = Math.max(0, (block.extent ?? 0) - block.size)
      continue
    }
    if (!section.lines.length && !section.note.trim()) continue
    const sectionGap = first ? m.sectionGap + 4 : m.sectionGap
    first = false
    carry = Math.max(0, carry - sectionGap)
    const name = section.name.trim() ? sectionLabel(section.name) : ''
    // The head: the section's name, its note, and its first line, kept together.
    const head: Mark[] = []
    let y = 0
    let marginY = 0
    if (inline && name) {
      head.push(label(name, m.left, 9, m))
      y = 22
    }
    if (section.note.trim()) {
      if (notesInline) {
        const n = noteMarks(section.note, m.left, m.measure, m)
        head.push(...shift(n.marks, y))
        y += n.height + 8
      } else {
        const n = noteMarks(section.note, m.notesX, m.notesW, m)
        head.push(...shift(n.marks, carry))
        marginY = carry + n.height + 8
      }
    }
    const rowsTop = y
    const lines = section.lines.map((l) => ({ line: l, ...lineRows(l, m) }))
    const firstLine = lines[0]
    if (firstLine) {
      head.push(...shift(firstLine.marks, y))
      y += firstLine.height
    }
    if (!inline && name) {
      // The name sits level with the first lyric it heads (or the chords of an intro).
      const fl = firstLine?.line
      const labelY = !fl
        ? m.noteLeading / 2
        : fl.text === ''
          ? m.chordRow / 2
          : fl.chords.length
            ? m.chordRow + m.lyricRow / 2
            : m.lyricRow / 2
      head.push(label(name, m.left - COL_GAP, rowsTop + labelY, m, 'right'))
    }
    if (firstLine?.line.note?.trim()) {
      const n = noteLine(firstLine.line.note, m, rowsTop, y, Math.max(marginY, carry))
      head.push(...n.marks)
      y = n.bottom
      marginY = n.marginBottom
    }
    blocks.push({ size: y, extent: marginY, gap: sectionGap, marks: head })
    carry = Math.max(0, marginY - y)

    for (const l of lines.slice(1)) {
      const marks = [...l.marks]
      let size = l.height
      carry = Math.max(0, carry - m.lineGap)
      let margin = 0
      if (l.line.note?.trim()) {
        const n = noteLine(l.line.note, m, 0, size, carry)
        marks.push(...n.marks)
        size = n.bottom
        margin = n.marginBottom
      }
      blocks.push({ size, extent: margin, gap: m.lineGap, marks })
      carry = Math.max(0, Math.max(margin, carry) - size)
    }
  }
  return blocks
}

/**
 * A section added on the card, which has no lines. A repeat prints its name
 * and "As above", its note beside it like any section's. A cue (Interlude,
 * Tag…) prints its name with its note as its content, and a Note just the note.
 */
function addedBlock(sections: SheetSection[], index: number, m: Metrics, carryIn: number, first: boolean): Block | null {
  const section = sections[index]
  const repeat = repeatOf(sections, index)
  const note = section.note.trim()
  const bare = !section.name.trim() || sectionKind(section.name) === 'Note'
  if (!repeat && bare && !note) return null
  const gap = first ? m.sectionGap + 4 : m.sectionGap
  const carry = Math.max(0, carryIn - gap)
  const inline = !m.spec.col
  const notesInline = m.notesW === 0
  const name = !repeat && bare ? '' : sectionLabel(section.name)
  const marks: Mark[] = []
  let y = 0
  if (inline && name) {
    marks.push(label(name, m.left, 9, m))
    y = 22
  }
  const rowsTop = y
  let extent = 0
  if (repeat) {
    const where = repeatsAbove(sections, index) ? 'As above' : 'As below'
    marks.push(text(where, m.left, y + m.lyricRow / 2, m.fonts.lyric, C.muted))
    y += m.lyricRow
    if (note && !notesInline) {
      const n = noteMarks(section.note, m.notesX, m.notesW, m)
      const top = Math.max(rowsTop, carry)
      marks.push(...shift(n.marks, top))
      extent = top + n.height
    } else if (note) {
      const n = noteMarks(section.note, m.left, m.measure, m)
      marks.push(...shift(n.marks, y + 4))
      y += 4 + n.height + 4
    }
  } else if (note) {
    // A cue's note is all it has: in the flow, where its lyrics would be.
    const n = noteMarks(section.note, m.left, m.measure, m)
    marks.push(...shift(n.marks, y))
    y += n.height
  } else {
    // A cue with nothing to add: just its name, a row high.
    y = Math.max(y, inline ? y : m.lyricRow)
  }
  if (!inline && name) {
    const mid = repeat ? m.lyricRow / 2 : note ? m.noteLeading / 2 : m.lyricRow / 2
    marks.push(label(name, m.left - COL_GAP, rowsTop + mid, m, 'right'))
  }
  return { size: y, extent, gap, marks }
}

/** A line's note: under the line on a phone, beside it on A4 (below any note already in the margin). */
function noteLine(note: string, m: Metrics, lineTop: number, lineBottom: number, marginTop: number) {
  if (m.notesW === 0) {
    const n = noteMarks(note, m.left, m.measure, m)
    return { marks: shift(n.marks, lineBottom + 4), bottom: lineBottom + 4 + n.height + 4, marginBottom: 0 }
  }
  const n = noteMarks(note, m.notesX, m.notesW, m)
  const top = Math.max(lineTop, marginTop)
  return { marks: shift(n.marks, top), bottom: lineBottom, marginBottom: top + n.height }
}

/* ---- public API ------------------------------------------------------------ */

export interface SheetMeta {
  /** The song's number in its set, when it has one. */
  number?: number
  /** The set it's in, e.g. "Worship". */
  set?: string
  /** The checklist's Sunday. */
  date?: string
}

function sheetText(song: Song): string {
  const bits = [song.name, song.key, song.sheet?.titleTamil ?? '', 'Key Song Verse 0123456789 ·']
  for (const s of song.sheet?.sections ?? []) {
    bits.push(s.name, s.note)
    for (const l of s.lines) bits.push(l.text, l.note ?? '', ...l.chords.map((c) => c.chord))
  }
  return bits.join(' ')
}

/** The faces must be in memory before the first fillText, or the canvas draws a fallback. */
async function ensureFonts(song: Song) {
  if (!document.fonts?.load) return
  const sample = sheetText(song)
  const loads = [400, 500, 600, 700].flatMap((w) => [
    document.fonts.load(font(w, 16), sample),
    document.fonts.load(font(w, 16, true), sample),
  ])
  await Promise.race([Promise.allSettled(loads), new Promise((r) => setTimeout(r, 3000))])
  widths.clear()
}

export async function layoutChordSheet(song: Song, format: SheetFormat, meta: SheetMeta = {}): Promise<SheetLayout> {
  await ensureFonts(song)
  const spec = SPECS[format]
  // The margin column, for notes beside lines and sections; a cue's note sits in the flow instead.
  const sections = song.sheet?.sections ?? []
  const hasNotes = sections.some((s, i) =>
    isAdded(s) ? !!repeatOf(sections, i) && !!s.note.trim() : !!s.note.trim() || s.lines.some((l) => l.note?.trim()),
  )
  const m = metricsFor(spec, hasNotes)
  const blocks = sheetBlocks(song, m, meta)
  const maxH = spec.pageHeight ? spec.pageHeight - spec.padTop - spec.padBottom : PHONE_MAX_CONTENT
  const pages = pack(blocks, maxH).map((run) => ({
    placed: run,
    height: Math.max(0, ...run.map(({ item, at }) => at + Math.max(item.size, item.extent ?? 0))),
  }))
  const total = pages.length

  const pageSize = (i: number) => ({
    width: spec.width,
    height: spec.pageHeight ?? spec.padTop + pages[i].height + spec.padBottom,
  })

  const paint = (i: number, scale: number, run?: PageRun) => {
    const { width, height } = pageSize(i)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = C.paper
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.scale(canvas.width / width, canvas.height / height)
    ctx.textBaseline = 'middle'
    for (const { item, at } of pages[i].placed) {
      const top = spec.padTop + at
      for (const mk of item.marks) {
        ctx.fillStyle = mk.color
        if (mk.kind === 'rect') ctx.fillRect(mk.x, top + mk.y, mk.w, mk.h)
        else {
          ctx.font = mk.font
          ctx.textAlign = mk.align ?? 'left'
          setTracking(ctx, mk.track ?? 0)
          ctx.fillText(mk.text, mk.x, top + mk.y)
          setTracking(ctx, 0)
        }
      }
    }
    if (format === 'a4') {
      // "En Yesurajavukke · Key E" on the left, the page on the right.
      const fy = height - spec.padBottom / 2
      ctx.font = font(400, FOOT_SIZE)
      ctx.fillStyle = C.muted
      ctx.textAlign = 'left'
      ctx.fillText(`${song.name.trim() || 'Untitled song'}${song.key ? ` · Key ${song.key}` : ''}`, spec.padX, fy)
      // In a send, the folio counts every page; on its own, the sheet's.
      const folio = run ?? { page: i + 1, total }
      if (folio.total > 1) {
        ctx.font = font(600, FOOT_SIZE)
        ctx.textAlign = 'right'
        ctx.fillText(`${folio.page} / ${folio.total}`, width - spec.padX, fy)
      }
    }
    return canvas
  }

  return { format, pageCount: total, pageSize, paint }
}
