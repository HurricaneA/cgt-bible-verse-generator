/*
 * Draws the MD checklist as a sheet: A4 pages for printing and the PDF, or a
 * phone-width image for reading in WhatsApp.
 *
 * Text is drawn as text at the output resolution, never captured from the
 * DOM, so it stays sharp at 300 DPI. Layout happens once in CSS-px units;
 * `paint(i, scale)` then rasterises any page at any scale, which keeps the
 * on-screen preview identical to the exported file.
 */

import {
  PARTS,
  ENDINGS,
  isTamil,
  longDate,
  songNumbers,
  type Checklist,
  type Part,
  type Song,
  type Cue,
} from './checklist'

export type SheetFormat = 'a4' | 'phone'

interface Spec {
  width: number
  /** Fixed for A4; phone pages are as tall as their content. */
  pageHeight: number | null
  padX: number
  padTop: number
  padBottom: number
  label: number
  title: number
}

const SPECS: Record<SheetFormat, Spec> = {
  // 794×1123 CSS px is A4 at 96 DPI; the export scales it to 300 DPI.
  a4: { width: 794, pageHeight: 1123, padX: 56, padTop: 52, padBottom: 64, label: 112, title: 26 },
  phone: { width: 400, pageHeight: null, padX: 18, padTop: 24, padBottom: 28, label: 100, title: 23 },
}

/** Export scales: A4 at exactly 300 DPI, phone at 3× (1200 px wide). */
export const EXPORT_SCALE: Record<SheetFormat, number> = { a4: 300 / 96, phone: 3 }

// Phone images stay under ~14k px tall at 3×, inside every browser's canvas
// limits; anything longer continues in a second image.
const PHONE_MAX_CONTENT = 4400

// The light palette from tokens.css, converted to sRGB. The sheet is paper:
// it ignores the UI theme. The Remember badge's amber is deeper than the UI's
// glow so its white "!" still reads (4:1), on paper and on its pale gold bar.
const C = {
  paper: '#ffffff',
  ink: '#241c18',
  muted: '#6a615c',
  border: '#ded9d5',
  borderStrong: '#b1a9a3',
  primary: '#b34a00',
  primarySoft: '#feece0',
  accent: '#b26f19',
  accentSoft: '#fdf0c7',
  accentInk: '#6e4604',
  surface: '#f9f8f7',
  surface2: '#f3f1f0',
}

const FAMILY = `"Source Sans 3", "Noto Sans Tamil", system-ui, -apple-system, "Segoe UI", sans-serif`
const font = (weight: number, size: number) => `${weight} ${size}px ${FAMILY}`

const BODY = 14.5
const LABEL = 13

/* ---- text helpers --------------------------------------------------------- */

let measurer: CanvasRenderingContext2D | null = null
function measureCtx(): CanvasRenderingContext2D {
  if (!measurer) measurer = document.createElement('canvas').getContext('2d')!
  return measurer
}

const metricsCache = new Map<string, { asc: number; desc: number }>()
function metrics(ctx: CanvasRenderingContext2D, f: string, size: number) {
  let m = metricsCache.get(f)
  if (!m) {
    ctx.font = f
    const t = ctx.measureText('Hgஇ')
    m = {
      asc: t.fontBoundingBoxAscent || size * 0.92,
      desc: t.fontBoundingBoxDescent || size * 0.26,
    }
    metricsCache.set(f, m)
  }
  return m
}

/** Line height that leaves Tamil's tall vowel signs room to breathe. */
function lineHeight(size: number, text: string) {
  return Math.round(size * (isTamil(text) ? 1.7 : 1.4) * 10) / 10
}

type Segmenter = { segment(s: string): Iterable<{ segment: string }> }
function graphemes(word: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: object) => Segmenter }).Segmenter
  if (Seg) return Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(word), (s) => s.segment)
  return Array.from(word)
}

/**
 * Word-wraps text to a width. Respects line breaks typed by the user,
 * hard-breaks a single token too long for the line (a pasted link, a long
 * chord run with no spaces), and supports an indent on the first line so a
 * pill can sit in front of the text.
 */
export function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  indent = 0,
): string[] {
  const lines: string[] = []
  const avail = () => width - (lines.length === 0 ? indent : 0)
  const fits = (s: string) => ctx.measureText(s).width <= avail()

  for (const para of text.replace(/\r/g, '').split('\n')) {
    const words = para.split(/[ \t]+/).filter(Boolean)
    if (words.length === 0) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (fits(candidate)) {
        line = candidate
        continue
      }
      if (line) {
        lines.push(line)
        line = ''
      }
      if (fits(word)) {
        line = word
        continue
      }
      let chunk = ''
      for (const g of graphemes(word)) {
        if (chunk && !fits(chunk + g)) {
          lines.push(chunk)
          chunk = g
        } else {
          chunk += g
        }
      }
      line = chunk
    }
    lines.push(line)
  }
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

/** Draws one line of text vertically centred in a line box starting at `top`. */
function drawLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  top: number,
  lineH: number,
  f: string,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
) {
  const m = metrics(ctx, f, size)
  ctx.font = f
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, x, top + (lineH - (m.asc + m.desc)) / 2 + m.asc)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** A rounded label like "Key C" or "Crash". Returns its width. */
function pillWidth(ctx: CanvasRenderingContext2D, text: string, size: number, padX: number) {
  ctx.font = font(600, size)
  return ctx.measureText(text).width + padX * 2
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  h: number,
  size: number,
  padX: number,
  colors: { fill: string; stroke: string; text: string },
) {
  const w = pillWidth(ctx, text, size, padX)
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, h / 2)
  ctx.fillStyle = colors.fill
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = colors.stroke
  ctx.stroke()
  drawLine(ctx, text, x + padX, y, h, font(600, size), size, colors.text)
  return w
}

function hairline(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, color = C.border) {
  ctx.fillStyle = color
  ctx.fillRect(x1, y, x2 - x1, 1)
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
}

function headerBlock(c: Checklist, f: Frame): Block {
  const ctx = measureCtx()
  const { w, spec } = f
  const rows: Block[] = []

  if (c.church.trim()) {
    const lh = lineHeight(13.5, c.church)
    ctx.font = font(650, 13.5)
    const lines = wrapLines(ctx, c.church.trim(), w)
    rows.push({
      h: lines.length * lh + 4,
      draw: (g, x, y) =>
        lines.forEach((l, i) => drawLine(g, l, x, y + i * lh, lh, font(650, 13.5), 13.5, C.primary)),
    })
  }

  const titleH = Math.round(spec.title * 1.25)
  rows.push({
    h: titleH + 2,
    draw: (g, x, y) => drawLine(g, 'MD checklist', x, y, titleH, font(700, spec.title), spec.title, C.ink),
  })

  // Date, then the occasion. They share a line when both fit.
  const date = longDate(c.date)
  const title = c.title.trim()
  const lh = lineHeight(15, title)
  ctx.font = font(400, 15)
  const dateW = ctx.measureText(date).width
  ctx.font = font(650, 15)
  const sep = '  ·  '
  const titleW = title ? ctx.measureText(sep + title).width : 0
  const together = !title || dateW + titleW <= w
  const titleLines = title && !together ? wrapLines(ctx, title, w) : []
  rows.push({
    h: lh * (1 + titleLines.length),
    draw: (g, x, y) => {
      drawLine(g, date, x, y, lh, font(400, 15), 15, C.muted)
      if (title && together) {
        drawLine(g, sep + title, x + dateW, y, lh, font(650, 15), 15, C.accentInk)
      }
      titleLines.forEach((l, i) => drawLine(g, l, x, y + (i + 1) * lh, lh, font(650, 15), 15, C.accentInk))
    },
  })

  const ruleGap = 16
  const total = rows.reduce((s, r) => s + r.h, 0) + ruleGap + 1
  return {
    h: total,
    draw: (g, x, y) => {
      let yy = y
      for (const r of rows) {
        r.draw(g, x, yy)
        yy += r.h
      }
      hairline(g, x, x + w, yy + ruleGap - 1, C.borderStrong)
    },
  }
}

function setHeadingBlock(title: string, songs: number, f: Frame): Block {
  const ctx = measureCtx()
  const label = title.trim() || 'Untitled set'
  const count = songs === 0 ? '' : songs === 1 ? '1 song' : `${songs} songs`
  const lh = lineHeight(16.5, label)
  ctx.font = font(700, 16.5)
  const lines = wrapLines(ctx, label, f.w - 90)
  const lastW = ctx.measureText(lines[lines.length - 1]).width
  ctx.font = font(400, 13)
  const countW = count ? ctx.measureText(count).width : 0
  return {
    h: lines.length * lh + 6,
    draw: (g, x, y) => {
      lines.forEach((l, i) => drawLine(g, l, x, y + i * lh, lh, font(700, 16.5), 16.5, C.primary))
      const ly = y + (lines.length - 1) * lh
      let cx = x + lastW + 10
      if (count) {
        drawLine(g, count, cx, ly, lh, font(400, 13), 13, C.muted)
        cx += countW + 12
      }
      if (cx < x + f.w) hairline(g, cx, x + f.w, Math.round(ly + lh / 2), C.border)
    },
  }
}

function songHeadBlock(song: Song, n: number | undefined, f: Frame): Block {
  const ctx = measureCtx()
  const padX = 12
  const padY = 9
  const numD = 24
  const name = song.name.trim()
  const keyText = song.key ? `Key ${song.key}` : ''
  const keyW = keyText ? pillWidth(ctx, keyText, 13, 9) : 0
  const nameX = padX + (n ? numD + 10 : 0)
  const nameW = f.w - nameX - padX - (keyW ? keyW + 12 : 0)
  const size = 17
  const lh = lineHeight(size, name)
  ctx.font = font(700, size)
  const lines = name ? wrapLines(ctx, name, nameW) : ['Untitled song']
  const h = Math.max(lines.length * lh, numD) + padY * 2

  return {
    h,
    draw: (g, x, y) => {
      roundRect(g, x, y, f.w, h, 8)
      g.fillStyle = C.primarySoft
      g.fill()
      if (n) {
        const cy = y + padY + Math.min(lh, h - padY * 2) / 2
        g.beginPath()
        g.arc(x + padX + numD / 2, cy, numD / 2, 0, Math.PI * 2)
        g.fillStyle = C.primary
        g.fill()
        drawLine(g, String(n), x + padX + numD / 2, cy - lh / 2, lh, font(700, 13), 13, C.paper, 'center')
      }
      lines.forEach((l, i) =>
        drawLine(g, l, x + nameX, y + padY + i * lh, lh, font(700, size), size, name ? C.ink : C.muted),
      )
      if (keyText) {
        const ph = 22
        drawPill(g, keyText, x + f.w - padX - keyW, y + padY + (Math.min(lh, numD) - ph) / 2 + 1, ph, 13, 9, {
          fill: C.paper,
          stroke: C.primary,
          text: C.primary,
        })
      }
    },
  }
}

/** One labelled row: a part of a song, or a cue such as Announcement. */
function rowBlock(
  opts: {
    label: string
    text: string
    pill?: string
    remember?: boolean
    cue?: boolean
    divider: boolean
  },
  f: Frame,
): Block {
  const ctx = measureCtx()
  const padX = 12
  const padY = opts.cue ? 10 : 7
  const textX = padX + f.spec.label
  const textW = f.w - textX - padX
  const weight = opts.remember ? 600 : 400
  const lh = lineHeight(BODY, opts.text)
  const pillH = 20
  const pillW = opts.pill ? pillWidth(ctx, opts.pill, 12.5, 8) : 0
  ctx.font = font(weight, BODY)
  const lines = opts.text.trim()
    ? wrapLines(ctx, opts.text.trim(), textW, pillW ? pillW + 8 : 0)
    : ['']

  const labelSize = opts.cue ? 14 : LABEL
  const labelWeight = opts.cue ? 700 : 600
  const labelLh = lineHeight(labelSize, opts.label)
  ctx.font = font(labelWeight, labelSize)
  const iconW = opts.remember ? 22 : 0
  const labelLines = wrapLines(ctx, opts.label, f.spec.label - 10 - iconW)
  const h =
    Math.max(lines.length * lh, labelLines.length * labelLh) + padY * 2 + (opts.remember ? 4 : 0)

  return {
    h,
    draw: (g, x, y) => {
      let top = y + padY
      if (opts.cue) {
        roundRect(g, x + 0.5, y + 0.5, f.w - 1, h - 1, 8)
        g.fillStyle = C.surface
        g.fill()
        g.strokeStyle = C.border
        g.lineWidth = 1
        g.stroke()
      } else if (opts.remember) {
        roundRect(g, x, y + 2, f.w, h - 4, 7)
        g.fillStyle = C.accentSoft
        g.fill()
        top += 2
      }

      let lx = x + padX
      if (opts.remember) {
        // "!" badge: the highlight never relies on colour alone.
        const r = 8
        const cy = top + Math.min(lh, labelLh) / 2
        g.beginPath()
        g.arc(lx + r, cy, r, 0, Math.PI * 2)
        g.fillStyle = C.accent
        g.fill()
        drawLine(g, '!', lx + r, cy - 8, 16, font(800, 12), 12, C.paper, 'center')
        lx += iconW
      }
      const labelColor = opts.remember ? C.accentInk : opts.cue ? C.ink : C.muted
      labelLines.forEach((l, i) =>
        drawLine(g, l, lx, top + i * labelLh + (lh - labelLh) / 2, labelLh, font(labelWeight, labelSize), labelSize, labelColor),
      )

      if (opts.pill) {
        drawPill(g, opts.pill, x + textX, top + (lh - pillH) / 2, pillH, 12.5, 8, {
          fill: C.surface2,
          stroke: C.borderStrong,
          text: C.ink,
        })
      }
      lines.forEach((l, i) => {
        const ix = i === 0 && pillW ? pillW + 8 : 0
        drawLine(g, l, x + textX + ix, top + i * lh, lh, font(weight, BODY), BODY, C.ink)
      })

      if (opts.divider) hairline(g, x + padX, x + f.w - padX, y + h - 1)
    },
  }
}

function partBlock(part: Part, divider: boolean, f: Frame): Block {
  const info = PARTS[part.type]
  if (part.type === 'note' && part.remember) {
    return rowBlock({ label: 'Remember', text: part.text, remember: true, divider: false }, f)
  }
  const pill =
    part.type === 'ending' && part.ending
      ? ENDINGS.find((e) => e.value === part.ending)?.label
      : undefined
  return rowBlock({ label: info.label, text: part.text, pill, divider }, f)
}

function cueBlock(cue: Cue, f: Frame): Block {
  return rowBlock({ label: cue.label.trim() || 'Cue', text: cue.text, cue: true, divider: false }, f)
}

function buildGroups(c: Checklist, f: Frame): Group[] {
  const groups: Group[] = [{ blocks: [headerBlock(c, f)], gapBefore: 0 }]

  for (const set of c.sets) {
    const songs = set.items.filter((i) => i.kind === 'song').length
    groups.push({ blocks: [setHeadingBlock(set.title, songs, f)], gapBefore: 22, keepWithNext: true })
    const numbers = songNumbers(set)

    set.items.forEach((item, idx) => {
      const gapBefore = idx === 0 ? 10 : item.kind === 'cue' ? 10 : 16
      if (item.kind === 'cue') {
        groups.push({ blocks: [cueBlock(item, f)], gapBefore })
        return
      }
      const blocks = [songHeadBlock(item, numbers.get(item.id), f)]
      item.parts.forEach((p, i) => {
        const next = item.parts[i + 1]
        // No rule under the last row, or against a highlighted note.
        const divider = !!next && !(next.type === 'note' && next.remember)
        blocks.push(partBlock(p, divider && !(p.type === 'note' && p.remember), f))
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

export interface SheetLayout {
  format: SheetFormat
  pageCount: number
  /** CSS-px size of a page; multiply by the scale for pixels. */
  pageSize: (i: number) => { width: number; height: number }
  paint: (i: number, scale: number) => HTMLCanvasElement
}

function allText(c: Checklist): string {
  const bits = [c.church, c.title, 'MD checklist Sunday Key Remember 0123456789 ·']
  for (const s of c.sets) {
    bits.push(s.title)
    for (const i of s.items) {
      if (i.kind === 'cue') bits.push(i.label, i.text)
      else bits.push(i.name, i.key, ...i.parts.map((p) => p.text))
    }
  }
  return bits.join(' ')
}

/**
 * The fonts must be in memory before the first fillText, or the canvas
 * silently draws in a fallback face. Passing the real text pulls in exactly
 * the unicode-range subsets it needs (Tamil included). Gives up after a few
 * seconds offline and draws with the system face instead.
 */
async function ensureFonts(c: Checklist) {
  if (!document.fonts?.load) return
  const sample = allText(c)
  const loads = [400, 600, 650, 700, 800].map((w) => document.fonts.load(font(w, 16), sample))
  await Promise.race([Promise.allSettled(loads), new Promise((r) => setTimeout(r, 3000))])
  metricsCache.clear()
}

export async function layoutChecklist(c: Checklist, format: SheetFormat): Promise<SheetLayout> {
  await ensureFonts(c)
  const spec = SPECS[format]
  const frame: Frame = { spec, w: spec.width - spec.padX * 2 }
  const groups = buildGroups(c, frame)
  const maxH = spec.pageHeight ? spec.pageHeight - spec.padTop - spec.padBottom : PHONE_MAX_CONTENT
  const pages = paginate(groups, maxH)
  const total = pages.length

  const pageSize = (i: number) => ({
    width: spec.width,
    height: spec.pageHeight ?? spec.padTop + pages[i].height + spec.padBottom,
  })

  const paint = (i: number, scale: number) => {
    const { width, height } = pageSize(i)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.scale(canvas.width / width, canvas.height / height)
    ctx.fillStyle = C.paper
    ctx.fillRect(0, 0, width, height)

    for (const p of pages[i].placed) p.block.draw(ctx, spec.padX, spec.padTop + p.y)

    if (total > 1) {
      const lh = 16
      const fy = height - spec.padBottom + (spec.padBottom - lh) / 2
      const left = format === 'a4' ? `MD checklist · ${longDate(c.date)}` : ''
      if (left) drawLine(ctx, left, spec.padX, fy, lh, font(400, 11.5), 11.5, C.muted)
      drawLine(ctx, `${i + 1} / ${total}`, width - spec.padX, fy, lh, font(600, 11.5), 11.5, C.muted, 'right')
    }
    return canvas
  }

  return { format, pageCount: total, pageSize, paint }
}
