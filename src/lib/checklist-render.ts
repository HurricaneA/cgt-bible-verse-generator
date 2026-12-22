/*
 * Draws the MD checklist as a sheet: A4 pages for printing and the PDF, or a
 * phone-width image for reading in WhatsApp.
 *
 * Text is drawn as text at the output resolution, never captured from the
 * DOM, so it stays sharp at 300 DPI. Layout happens once in CSS-px units;
 * `paint(i, scale)` then rasterises any page at any scale, which keeps the
 * on-screen preview identical to the exported file. The page sizes, palette
 * and text helpers every sheet shares are in render-text.ts.
 */

import {
  PARTS,
  ENDINGS,
  isBlankPart,
  longDate,
  songNumbers,
  type Checklist,
  type Part,
  type Song,
  type Cue,
} from './checklist'
import { sectionSummaries } from './chordsheet'
import {
  C,
  FOOT_SIZE,
  SMALL_CAPS_TRACK,
  capsLines,
  drawLine,
  ensureFonts,
  font,
  lineHeight,
  measureCtx,
  rule,
  wrapLines,
  type PageRun,
  type SheetFormat,
  type SheetLayout,
} from './render-text'

// The page, type and text helpers are shared with every sheet (render-text.ts);
// re-exported so what imported them from here keeps working.
export {
  A4_PX,
  C,
  EXPORT_SCALE,
  FOOT_SIZE,
  drawLine,
  ensureFonts,
  font,
  wrapLines,
  type PageRun,
  type SheetFormat,
  type SheetLayout,
} from './render-text'

interface Spec {
  width: number
  /** Fixed for A4; phone pages are as tall as their content. */
  pageHeight: number | null
  padX: number
  padTop: number
  padBottom: number
  /** The margin column: song numbers and part names, as in the song book. */
  margin: number
  /** Between the margin and the text. */
  gap: number
  title: number
  body: number
  label: number
  num: number
  name: number
}

const SPECS: Record<SheetFormat, Spec> = {
  // 794×1123 CSS px is A4 at 96 DPI; the export scales it to 300 DPI.
  a4: {
    width: 794,
    pageHeight: 1123,
    padX: 56,
    padTop: 52,
    padBottom: 64,
    margin: 100,
    gap: 16,
    title: 26,
    body: 14,
    label: 10.5,
    num: 26,
    name: 16.5,
  },
  phone: {
    width: 400,
    pageHeight: null,
    padX: 18,
    padTop: 24,
    padBottom: 28,
    margin: 70,
    gap: 10,
    title: 22,
    body: 13.5,
    label: 9.5,
    num: 21,
    name: 15.5,
  },
}

// Phone images stay under ~14k px tall at 3×, inside every browser's canvas
// limits; anything longer continues in a second image.
const PHONE_MAX_CONTENT = 4400

/* ---- text helpers --------------------------------------------------------- */

/** A word in a thin ruled box, like "Crash". Returns its width. */
function tagWidth(ctx: CanvasRenderingContext2D, text: string, size: number, padX: number) {
  ctx.font = font(600, size)
  return ctx.measureText(text).width + padX * 2
}

function drawTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, h: number, size: number, padX: number) {
  const w = tagWidth(ctx, text, size, padX)
  ctx.lineWidth = 1
  ctx.strokeStyle = C.ink
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  drawLine(ctx, text, x + padX, y, h, font(600, size), size, C.ink)
  return w
}

/* ---- blocks --------------------------------------------------------------- */

interface Block {
  h: number
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number) => void
}

interface Group {
  blocks: Block[]
  gapBefore: number
  /** Set headings never end a page on their own. */
  keepWithNext?: boolean
}

interface Frame {
  spec: Spec
  /** Content width. */
  w: number
  /** Where the text column starts, from the content's left edge. */
  textX: number
  /** The text column's width. */
  textW: number
}

function headerBlock(c: Checklist, f: Frame): Block {
  const ctx = measureCtx()
  const { w, spec } = f
  const rows: Block[] = []

  const titleH = Math.round(spec.title * 1.25)
  rows.push({
    h: titleH + 2,
    draw: (g, x, y) => drawLine(g, 'MD checklist', x, y, titleH, font(700, spec.title), spec.title, C.ink),
  })

  // Under the title, one line: who, which Sunday, what Sunday. Each part
  // follows the last when it fits, or starts the next line; empty ones go.
  const size = spec.body
  const parts = [
    { text: c.church.trim(), weight: 400, color: C.muted },
    { text: longDate(c.date), weight: 400, color: C.muted },
    { text: c.title.trim(), weight: 600, color: C.ink },
  ].filter((p) => p.text)
  const sep = '  ·  '
  ctx.font = font(400, size)
  const sepW = ctx.measureText(sep).width
  const runs: { line: number; x: number; text: string; weight: number; color: string }[] = []
  let line = 0
  let at = 0
  for (const p of parts) {
    ctx.font = font(p.weight, size)
    const width = ctx.measureText(p.text).width
    if (at > 0 && at + sepW + width <= w) {
      runs.push({ line, x: at, text: sep, weight: 400, color: C.muted })
      runs.push({ line, x: at + sepW, text: p.text, weight: p.weight, color: p.color })
      at += sepW + width
      continue
    }
    if (at > 0) line++
    wrapLines(ctx, p.text, w).forEach((l, i) => {
      if (i > 0) line++
      runs.push({ line, x: 0, text: l, weight: p.weight, color: p.color })
      at = ctx.measureText(l).width
    })
  }
  if (runs.length) {
    const lh = lineHeight(size, parts.map((p) => p.text).join(' '))
    rows.push({
      h: lh * (line + 1),
      draw: (g, x, y) =>
        runs.forEach((r) => drawLine(g, r.text, x + r.x, y + r.line * lh, lh, font(r.weight, size), size, r.color)),
    })
  }

  const total = rows.reduce((s, r) => s + r.h, 0)
  return {
    h: total,
    draw: (g, x, y) => {
      let yy = y
      for (const r of rows) {
        r.draw(g, x, yy)
        yy += r.h
      }
    },
  }
}

/** The set's name in small capitals under a 3px rule, as each set opens in the song book. */
function setHeadingBlock(title: string, songs: number, f: Frame): Block {
  const size = f.spec.label + 1
  const label = title.trim() || 'Untitled set'
  const count = songs === 0 ? '' : songs === 1 ? '1 song' : `${songs} songs`
  const text = count ? `${label}  ·  ${count}` : label
  const lh = lineHeight(size, label) + 2
  const lines = capsLines(text, 700, size, f.w)
  const ruleH = 3
  const top = ruleH + 5
  return {
    h: top + lines.length * lh,
    draw: (g, x, y) => {
      rule(g, x, x + f.w, y, ruleH, C.ink)
      lines.forEach((l, i) =>
        drawLine(g, l, x, y + top + i * lh, lh, font(700, size), size, C.ink, 'left', SMALL_CAPS_TRACK),
      )
    },
  }
}

/** The song's number in the margin, its name over a rule, and its key as words. */
function songHeadBlock(song: Song, n: number | undefined, f: Frame): Block {
  const ctx = measureCtx()
  const { spec } = f
  const padTop = 8
  const padBottom = 5
  const name = song.name.trim()
  const keyText = song.key ? `Key ${song.key}` : ''
  const keySize = spec.body - 0.5
  ctx.font = font(600, keySize)
  const keyW = keyText ? ctx.measureText(keyText).width : 0
  const nameW = f.textW - (keyW ? keyW + 14 : 0)
  const size = spec.name
  const lh = lineHeight(size, name)
  ctx.font = font(700, size)
  const lines = name ? wrapLines(ctx, name, nameW) : ['Untitled song']
  const numH = Math.round(spec.num * 1.15)
  const h = padTop + Math.max(lines.length * lh, n ? numH - 4 : 0) + padBottom + 1

  return {
    h,
    draw: (g, x, y) => {
      if (n) {
        drawLine(g, String(n), x, y + padTop - 2, numH, font(700, spec.num), spec.num, C.ink)
      }
      lines.forEach((l, i) =>
        drawLine(g, l, x + f.textX, y + padTop + i * lh, lh, font(700, size), size, name ? C.ink : C.muted),
      )
      if (keyText) {
        drawLine(g, keyText, x + f.w, y + padTop, lh, font(600, keySize), keySize, C.ink, 'right')
      }
      // The song's rule, under its name across the text column.
      rule(g, x + f.textX, x + f.w, y + h - 1, 1, C.ink)
    },
  }
}

/** One row: its name in the margin, what the band needs to know beside it. */
function rowBlock(
  opts: {
    label: string
    text: string
    /** A word in a ruled box before the text, e.g. the Ending's "Crash". */
    tag?: string
    /** Chords set in bold before the text, e.g. an intro's. */
    chords?: string
    remember?: boolean
    /** A moment in the service that isn't a song: its words in italic. */
    cue?: boolean
    divider: boolean
  },
  f: Frame,
): Block {
  const ctx = measureCtx()
  const { spec } = f
  const size = spec.body
  const padY = opts.remember ? 8 : 5
  const boxPadX = opts.remember ? 8 : 0
  const textX = f.textX + boxPadX
  const textW = f.textW - boxPadX * 2
  const weight = opts.remember ? 600 : 400
  const italic = !!opts.cue
  const lh = lineHeight(size, opts.text)
  const tagH = Math.round(size * 1.3)
  const tagSize = size - 2.5
  const tagW = opts.tag ? tagWidth(ctx, opts.tag, tagSize, 5) : 0
  ctx.font = font(700, size)
  const chordsW = opts.chords ? ctx.measureText(opts.chords).width : 0
  const lead = tagW ? tagW + 8 : chordsW ? chordsW + 8 : 0
  ctx.font = font(weight, size, italic)
  const lines = opts.text.trim() ? wrapLines(ctx, opts.text.trim(), textW, lead) : ['']

  const labelSize = spec.label
  const labelLh = lineHeight(labelSize, opts.label) + 1
  const labelLines = capsLines(opts.label, 700, labelSize, spec.margin)
  const h = Math.max(lines.length * lh, labelLines.length * labelLh) + padY * 2

  return {
    h,
    draw: (g, x, y) => {
      const top = y + padY
      // Remember: a ruled box round the words.
      if (opts.remember) {
        g.lineWidth = 1.5
        g.strokeStyle = C.ink
        g.strokeRect(x + f.textX + 0.75, y + 2.75, f.textW - 1.5, h - 5.5)
      }
      // The name sits level with the first line of text, right-aligned to the margin.
      labelLines.forEach((l, i) =>
        drawLine(
          g,
          l,
          x + spec.margin,
          top + i * labelLh + (lh - labelLh) / 2,
          labelLh,
          font(700, labelSize),
          labelSize,
          C.ink,
          'right',
          SMALL_CAPS_TRACK,
        ),
      )
      if (opts.tag) drawTag(g, opts.tag, x + textX, top + (lh - tagH) / 2, tagH, tagSize, 5)
      else if (opts.chords) drawLine(g, opts.chords, x + textX, top, lh, font(700, size), size, C.ink)
      lines.forEach((l, i) => {
        const ix = i === 0 ? lead : 0
        drawLine(g, l, x + textX + ix, top + i * lh, lh, font(weight, size, italic), size, C.ink)
      })
      if (opts.divider) rule(g, x + f.textX, x + f.w, y + h - 1)
    },
  }
}

function partBlock(part: Part, divider: boolean, f: Frame): Block {
  const info = PARTS[part.type]
  if (part.type === 'note' && part.remember) {
    return rowBlock({ label: 'Remember', text: part.text, remember: true, divider: false }, f)
  }
  const tag =
    part.type === 'ending' && part.ending
      ? ENDINGS.find((e) => e.value === part.ending)?.label
      : undefined
  return rowBlock({ label: info.label, text: part.text, tag, divider }, f)
}

function cueBlock(cue: Cue, f: Frame): Block {
  return rowBlock({ label: cue.label.trim() || 'Cue', text: cue.text, cue: true, divider: true }, f)
}

function buildGroups(c: Checklist, f: Frame): Group[] {
  const groups: Group[] = [{ blocks: [headerBlock(c, f)], gapBefore: 0 }]

  for (const set of c.sets) {
    const songs = set.items.filter((i) => i.kind === 'song').length
    groups.push({ blocks: [setHeadingBlock(set.title, songs, f)], gapBefore: 22, keepWithNext: true })
    const numbers = songNumbers(set)

    set.items.forEach((item, idx) => {
      const gapBefore = idx === 0 ? 4 : item.kind === 'cue' ? 8 : 14
      if (item.kind === 'cue') {
        groups.push({ blocks: [cueBlock(item, f)], gapBefore })
        return
      }
      const blocks = [songHeadBlock(item, numbers.get(item.id), f)]
      // A chord sheet's sections the MD wrote notes for come first, in the
      // sheet's order, then the parts.
      type Row = { part: Part } | { label: string; text: string; chords?: string }
      const rows: Row[] = [
        ...sectionSummaries(item).map((s) => ({
          label: s.label,
          text: s.text,
          chords: s.chords.length ? s.chords.join(' ') : undefined,
        })),
        // A part with nothing in it isn't worth the band's attention.
        ...item.parts.filter((part) => !isBlankPart(part)).map((part) => ({ part })),
      ]
      const remember = (r?: Row) => !!r && 'part' in r && r.part.type === 'note' && !!r.part.remember
      rows.forEach((r, i) => {
        // No rule under the last row, or against a ruled Remember box.
        const divider = !!rows[i + 1] && !remember(rows[i + 1]) && !remember(r)
        blocks.push('part' in r ? partBlock(r.part, divider, f) : rowBlock({ ...r, divider }, f))
      })
      groups.push({ blocks, gapBefore })
    })
  }
  return groups
}

/* ---- pagination ------------------------------------------------------------ */

interface Placed {
  block: Block
  y: number
}

function paginate(groups: Group[], maxH: number): { placed: Placed[]; height: number }[] {
  const pages: { placed: Placed[]; height: number }[] = []
  let placed: Placed[] = []
  let y = 0

  const newPage = () => {
    pages.push({ placed, height: y })
    placed = []
    y = 0
  }
  const sum = (bs: Block[]) => bs.reduce((s, b) => s + b.h, 0)

  groups.forEach((g, gi) => {
    let gap = y === 0 ? 0 : g.gapBefore
    const total = sum(g.blocks)
    let needed = total
    const next = groups[gi + 1]
    if (g.keepWithNext && next) needed += next.gapBefore + sum(next.blocks.slice(0, 2))

    if (y > 0 && y + gap + Math.min(needed, maxH) > maxH) {
      newPage()
      gap = 0
    }

    y += gap
    if (y + total <= maxH) {
      for (const b of g.blocks) {
        placed.push({ block: b, y })
        y += b.h
      }
      return
    }
    // Too tall for one page: break between parts, keeping the song's heading
    // with its first part.
    g.blocks.forEach((b, bi) => {
      const unit = bi === 0 && g.blocks[1] ? b.h + g.blocks[1].h : b.h
      if (y > 0 && y + unit > maxH) newPage()
      placed.push({ block: b, y })
      y += b.h
    })
  })
  if (placed.length) pages.push({ placed, height: y })
  return pages
}

/* ---- public API ------------------------------------------------------------ */

function allText(c: Checklist): string {
  const bits = [c.church, c.title, 'MD checklist Sunday Key Remember 0123456789 ·']
  for (const s of c.sets) {
    bits.push(s.title)
    for (const i of s.items) {
      if (i.kind === 'cue') bits.push(i.label, i.text)
      else {
        bits.push(i.name, i.key, ...i.parts.map((p) => p.text))
        for (const s of sectionSummaries(i)) bits.push(s.label, s.text, ...s.chords)
      }
    }
  }
  return bits.join(' ')
}

export async function layoutChecklist(c: Checklist, format: SheetFormat): Promise<SheetLayout> {
  await ensureFonts(allText(c))
  const spec = SPECS[format]
  const w = spec.width - spec.padX * 2
  const frame: Frame = { spec, w, textX: spec.margin + spec.gap, textW: w - spec.margin - spec.gap }
  const groups = buildGroups(c, frame)
  const maxH = spec.pageHeight ? spec.pageHeight - spec.padTop - spec.padBottom : PHONE_MAX_CONTENT
  const pages = paginate(groups, maxH)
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
    ctx.scale(canvas.width / width, canvas.height / height)
    ctx.fillStyle = C.paper
    ctx.fillRect(0, 0, width, height)

    for (const p of pages[i].placed) p.block.draw(ctx, spec.padX, spec.padTop + p.y)

    // The running foot, as the chord sheets' pages have: what and which
    // Sunday on the left (A4), the folio on the right when there's more than
    // one page. A phone image is read on its own; it keeps only its folio.
    const lh = 16
    const fy = height - spec.padBottom + (spec.padBottom - lh) / 2
    const date = longDate(c.date)
    if (format === 'a4') {
      const left = date ? `MD checklist · ${date}` : 'MD checklist'
      drawLine(ctx, left, spec.padX, fy, lh, font(400, FOOT_SIZE), FOOT_SIZE, C.muted)
    }
    const folio = format === 'a4' && run ? run : { page: i + 1, total }
    if (folio.total > 1) {
      drawLine(ctx, `${folio.page} / ${folio.total}`, width - spec.padX, fy, lh, font(600, FOOT_SIZE), FOOT_SIZE, C.muted, 'right')
    }
    return canvas
  }

  return { format, pageCount: total, pageSize, paint }
}
