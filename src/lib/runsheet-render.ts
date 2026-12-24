/*
 * Draws a runsheet as A4 pages, landscape or portrait, for the PDF and the
 * PNGs the teams read at the sound desk or in WhatsApp.
 *
 * - Page 1 opens with which service and which Sunday, the occasion and the
 *   church, and when it runs. The column heads repeat on every page.
 * - The rows are a ruled table: a line under each row, and one between Time,
 *   Detail and each team column. The lines break only at a section.
 * - A section is a solid band across every column, with its name in small
 *   capitals and no time; one that runs on to the next page reads "WORSHIP
 *   continued". Song rows are tinted.
 * - The bands, the tint and the lines are the user's colours, in their light
 *   shades (runsheet-colors.ts). The usual ones still differ printed in grey:
 *   the band is dark, a song pale and the rest white.
 * - The row that starts the service carries a 1.5px black line across the page
 *   and SERVICE STARTS over its time; when it's the first row of its section,
 *   the band says it instead.
 * - A row is one line, as on screen: the length beside its start time, then
 *   the title. Notes and cells wrap and keep their line breaks.
 * - Song keys line up in a slot of their own at the right end of Detail.
 *   Titles wrap before it; notes run under it.
 * - Rows never split across a page unless one is taller than a page; then it
 *   splits at a line and goes on with "continued".
 * - Landscape text never shrinks to fit. Portrait is for having the service on
 *   one page: its columns share the width by what they hold, and its text goes
 *   down to 80% if that gets it there. If it doesn't, it stays full size and
 *   takes the pages it needs.
 *
 * In Hind Madurai, drawn as text at the output resolution like every sheet
 * (render-text.ts).
 */

import { isTamil, longDate } from './checklist'
import { anchorRow, isItem, type RunItem, type RunSection, type Runsheet } from './runsheet'
import { tableColors, type RunsheetColors, type TableColors } from './runsheet-colors'
import { computeTimes, formatMinutes, formatRange, formatTime, type SheetTimes } from './runsheet-time'
import {
  A4_PX,
  C,
  FOOT_SIZE,
  SMALL_CAPS_TRACK,
  drawLine,
  ensureFonts,
  font,
  measureCtx,
  track,
  wrapLines,
  type PageRun,
  type SheetLayout,
} from './render-text'

/** Which way up the A4 page is. */
export type RunsheetPage = 'landscape' | 'portrait'

interface Paper {
  /** At 96 DPI, in CSS px; the export scales it to 300 DPI. */
  width: number
  height: number
  padTop: number
  padX: number
  padBottom: number
}

const PAPER: Record<RunsheetPage, Paper> = {
  landscape: { width: A4_PX.height, height: A4_PX.width, padTop: 40, padX: 45, padBottom: 52 },
  portrait: { ...A4_PX, padTop: 32, padX: 28, padBottom: 48 },
}

/** The smallest a portrait page's text gets, in percent, to fit one page. */
const FIT_FLOOR = 80

const S = {
  /** Text to the nearest vertical line, or to the table's edge. */
  pad: 6,
  /** The start time's part of the margin on a landscape page. */
  timeW: 61,
  /** From the time to the length after it. */
  lenGap: 7,
  /** Detail's share against each team column's 1. */
  detailFr: 2.4,
  /** From a title to the key's slot. */
  keyGap: 10,
  h1: 24,
  sub: 13,
  head: 10,
  sec: 11,
  time: 15,
  ampm: 10.5,
  len: 10.5,
  title: 13.5,
  key: 12,
  body: 12,
}

/* ---- text ------------------------------------------------------------------ */

/** A text's line height: Tamil's tall vowel signs get more room. */
const lh = (size: number, ratio: number, text: string) =>
  Math.round(size * (isTamil(text) ? Math.max(ratio, 1.7) : ratio) * 10) / 10

function textWidth(text: string, weight: number, size: number) {
  const ctx = measureCtx()
  ctx.font = font(weight, size)
  return ctx.measureText(text).width
}

const widest = (texts: string[], weight: number, size: number) =>
  Math.max(0, ...texts.map((t) => textWidth(t, weight, size)))

function wrapText(text: string, weight: number, size: number, width: number) {
  const ctx = measureCtx()
  ctx.font = font(weight, size)
  return wrapLines(ctx, text, width)
}

/** Tracked small capitals in one line, left or right aligned. */
function caps(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  top: number,
  lineH: number,
  size: number,
  color = C.ink,
  align: CanvasTextAlign = 'left',
  tracking = SMALL_CAPS_TRACK,
) {
  drawLine(ctx, text.toUpperCase(), x, top, lineH, font(700, size), size, color, align, tracking)
}

/** Runs `measure` with small capitals set on the measuring context. */
function withCaps<T>(size: number, tracking: number, measure: (ctx: CanvasRenderingContext2D) => T): T {
  const ctx = measureCtx()
  ctx.font = font(700, size)
  track(ctx, tracking, size)
  const result = measure(ctx)
  track(ctx, 0, size)
  return result
}

const capsWidth = (text: string, size: number, tracking = SMALL_CAPS_TRACK) =>
  withCaps(size, tracking, (ctx) => ctx.measureText(text.toUpperCase()).width)

const capsWrap = (text: string, size: number, width: number, tracking = SMALL_CAPS_TRACK) =>
  withCaps(size, tracking, (ctx) => wrapLines(ctx, text.toUpperCase(), width))

/** Where drawLine sets the baseline in a line box, so columns of different sizes can share one. */
function baseline(weight: number, size: number, lineH: number) {
  const ctx = measureCtx()
  ctx.font = font(weight, size)
  const m = ctx.measureText('Hgஇ')
  const asc = m.fontBoundingBoxAscent || size * 0.92
  const desc = m.fontBoundingBoxDescent || size * 0.26
  return (lineH - (asc + desc)) / 2 + asc
}

/* ---- fills and lines ------------------------------------------------------- */

/** A box's left, top, right and bottom in output pixels, from layout px and a line's thickness. */
type Box = (
  px: (x: number) => number,
  py: (y: number) => number,
  thick: (w: number) => number,
) => [number, number, number, number]

/**
 * Fills on whole output pixels, whatever the scale: a band, a tint and a line
 * that share an edge meet with no seam, and a hairline is never a blur.
 */
function onPixels(ctx: CanvasRenderingContext2D, color: string, box: Box) {
  const { a, d, e, f } = ctx.getTransform()
  const [x0, y0, x1, y1] = box(
    (x) => Math.round(x * a + e),
    (y) => Math.round(y * d + f),
    (w) => Math.max(1, Math.round(w * a)),
  )
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = color
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
  ctx.restore()
}

/** A line across the table, just above an edge (a row's last pixels) or just below it. */
const lineAbove = (ctx: CanvasRenderingContext2D, y: number, w: number, color: string) =>
  onPixels(ctx, color, (px, py, thick) => [px(0), py(y) - thick(1), px(w), py(y)])
const lineBelow = (ctx: CanvasRenderingContext2D, y: number, w: number, h: number, color: string) =>
  onPixels(ctx, color, (px, py, thick) => [px(0), py(y), px(w), py(y) + thick(h)])

/* ---- the page's columns ----------------------------------------------------- */

/** What every try at a page starts from. */
interface Job {
  rs: Runsheet
  page: RunsheetPage
  times: SheetTimes
  heights: Heights
}

/** The page as it's laid out: the paper inside its padding, and where each column's text goes. */
interface Frame {
  /** The table's width and the page's height, in layout px: more of them when the text is smaller. */
  width: number
  height: number
  /** The start time ends here, right-aligned; the length starts after S.lenGap. */
  timeRight: number
  /** The margin's text ends here. */
  marginW: number
  detailX: number
  detailW: number
  /** A title stops here, before the key. The whole of Detail on a sheet with no keys. */
  titleW: number
  /** The keys' left edge, or null with no keys. */
  keyX: number | null
  keyW: number
  cellX: number[]
  cellW: number[]
}

const keyOf = (row: RunItem) => (row.song ? row.key.trim() : '')

/** The key's slot: as wide as the sheet's widest key, or its head. A longer one (typed by hand) wraps. */
function keySlot(rs: Runsheet): number {
  const keys = rs.rows.filter(isItem).map(keyOf).filter(Boolean)
  if (!keys.length) return 0
  return Math.ceil(Math.max(capsWidth('Key', S.head), Math.min(widest(keys, 700, S.key), 64)))
}

function frame({ rs, page, times, heights }: Job, scale: number, tight: boolean): Frame {
  const paper = PAPER[page]
  const width = (paper.width - paper.padX * 2) / scale
  const height = (paper.height - paper.padTop - paper.padBottom) / scale
  const gap = S.pad * 2

  const items = rs.rows.filter(isItem)
  const lengths = items.flatMap((r) => (r.minutes > 0 ? [formatMinutes(r.minutes)] : []))
  const lenW = Math.ceil(widest(['10 min', ...lengths], 600, S.len))
  let timeRight = S.timeW
  let marginW = timeRight + S.lenGap + lenW + 3
  if (page === 'portrait') {
    // Only as wide as this sheet's own times.
    const starts = items.map((r) => splitTime(times.rows.get(r.id)?.start ?? rs.service))
    timeRight = S.pad + Math.ceil(Math.max(capsWidth('Time', S.head), ...starts.map(timeWidth)))
    marginW = timeRight + S.lenGap + lenW
  }

  const detailX = marginW + gap
  const columns = rs.columns.length
  const free = width - S.pad - detailX - columns * gap
  const fr = free / (S.detailFr + columns)
  const even = [fr * S.detailFr, ...rs.columns.map(() => fr)]
  const [detailW, ...cellW] = page === 'portrait' ? shareWidth(free, even, heights, tight) : even

  const cellX: number[] = []
  let x = detailX + detailW + gap
  for (const w of cellW) {
    cellX.push(x)
    x += w + gap
  }
  const keyW = keySlot(rs)
  return {
    width,
    height,
    timeRight,
    marginW,
    detailX,
    detailW,
    titleW: titleWidth(detailW, keyW),
    keyX: keyW ? detailX + detailW - keyW : null,
    keyW,
    cellX,
    cellW,
  }
}

const titleWidth = (detailW: number, keyW: number) => (keyW ? detailW - keyW - S.keyGap : detailW)

/* ---- sharing a portrait page's width ------------------------------------------ */

/** How tall each row would be for one column (0 is Detail) at a width, and that column's least width. */
interface Heights {
  at: (column: number, width: number) => number[]
  least: number[]
  /** Its widest line, unwrapped. */
  most: number[]
}

/** A word wider than this (a link) may break; any other fits its column. */
const LONG_WORD = 120
/** The least width columns trade. */
const STEP = 4

/** Measured once for a sheet and remembered, since fitting a page asks for the same widths again. */
function columnHeights(rs: Runsheet): Heights {
  const items = rs.rows.filter(isItem)
  const keyW = keySlot(rs)
  const slot = keyW ? keyW + S.keyGap : 0
  const words = (text: string, weight: number, size: number) =>
    text.split(/\s+/).map((w) => textWidth(w, weight, size)).filter((w) => w <= LONG_WORD)
  const lines = (text: string, weight: number, size: number) =>
    text.split('\n').map((l) => textWidth(l, weight, size))

  const least = [Math.max(0, ...items.flatMap((r) => [...words(r.title, 700, S.title).map((w) => w + slot), ...words(r.notes, 500, S.body)]))]
  const most = [Math.max(0, ...items.flatMap((r) => [textWidth(r.title, 700, S.title) + slot, ...lines(r.notes, 500, S.body)]))]
  rs.columns.forEach((col, i) => {
    const head = headName(col.name, i)
    const cells = items.map((r) => r.cells[col.id] ?? '')
    least.push(Math.max(...head.split(/\s+/).map((w) => capsWidth(w, S.head)), ...cells.flatMap((t) => words(t, 500, S.body))))
    most.push(Math.max(capsWidth(head, S.head), ...cells.flatMap((t) => lines(t, 500, S.body))))
  })

  const known = least.map(() => new Map<number, number[]>())
  const at = (column: number, width: number) => {
    let heights = known[column].get(width)
    if (!heights) {
      heights = items.map((r) => {
        const set = column
          ? cellLines(r.cells[rs.columns[column - 1].id] ?? '', width)
          : detailLines(r, titleWidth(width, keyW), width, keyW)
        return set.reduce((y, l) => y + l.h, startOf(set[0], rowBaseline(r)))
      })
      known[column].set(width, heights)
    }
    return heights
  }
  return { at, least: least.map(Math.ceil), most: most.map(Math.ceil) }
}

/**
 * A portrait page's column widths: landscape's shares, but none under its
 * longest word (unless the page can't hold them all). `tight` is for a sheet
 * that doesn't fit like that: the columns then trade width, a step at a time,
 * for as long as that makes the rows shorter. They start both from those
 * shares and from what each column holds, since either can get stuck where
 * the other doesn't.
 */
function shareWidth(free: number, even: number[], heights: Heights, tight: boolean): number[] {
  const { least } = heights
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
  const spare = free - sum(least)
  if (even.length === 1) return even
  if (spare <= 0) return least.map((w) => (w * free) / sum(least))

  // In steps from the least, so every try asks for the same few widths.
  // Detail takes what rounding leaves.
  const steps = (w: number) => STEP * Math.floor(w / STEP)
  const over = (want: number[]) => {
    const extra = want.map((w, i) => Math.max(0, w - least[i]))
    const each = sum(extra) || 1
    const widths = least.map((w, i) => w + steps((extra[i] * spare) / each))
    widths[0] += steps(free - sum(widths))
    return widths
  }
  const whole = ([, ...cells]: number[]) => [free - sum(cells), ...cells]
  if (!tight) return whole(over(even))

  const total = (widths: number[]) => {
    const columns = widths.map((w, i) => heights.at(i, w))
    let height = 0
    for (let row = 0; row < columns[0].length; row++) {
      let h = TIME_H
      for (const c of columns) if (c[row] > h) h = c[row]
      height += h
    }
    return height
  }
  const trade = (start: number[]) => {
    let widths = start
    let height = total(widths)
    for (let step = STEP * 16; step >= STEP; step /= 2) {
      for (let better = true; better; ) {
        better = false
        const from = widths
        for (let i = 0; i < from.length; i++) {
          for (let j = 0; j < from.length; j++) {
            if (i === j || from[j] - step < least[j]) continue
            const next = from.map((w, c) => (c === i ? w + step : c === j ? w - step : w))
            const h = total(next)
            if (h < height - 0.5) {
              widths = next
              height = h
              better = true
            }
          }
        }
      }
    }
    return { widths, height }
  }
  const a = trade(over(even))
  const b = trade(over(heights.most.map((w, i) => Math.min(w, i ? 160 : 320))))
  return whole((b.height < a.height - 0.5 ? b : a).widths)
}

/* ---- blocks ---------------------------------------------------------------- */

/** Laid out without the colours, which come with the painting. */
type Draw = (ctx: CanvasRenderingContext2D, x: number, y: number, colors: TableColors) => void

/** Something placed on a page. paintTable draws the fills and lines round it. */
interface Block {
  /** A band is its own edge; the heads and the rows are ruled. */
  kind: 'header' | 'heads' | 'band' | 'row'
  h: number
  /** Across the whole table: the section's colour, or the songs'. */
  fill?: 'band' | 'song'
  /** The service starts here: its line runs along the top. */
  service?: boolean
  /** Its words. */
  draw: Draw
}

/** A line of a row, so a row taller than a page can be cut between lines. */
interface Piece {
  y: number
  h: number
  draw: Draw
}

/* ---- the header (page 1) ----------------------------------------------------- */

function headerBlock(rs: Runsheet, times: SheetTimes, f: Frame): Block {
  const service = `${formatTime(rs.service)} service`
  const date = longDate(rs.date)
  const h1H = Math.round(S.h1 * 1.2 * 10) / 10
  const rest = date ? ` · ${date}` : ''
  // The date goes under the service when the two don't fit one line.
  const serviceW = textWidth(service, 700, S.h1)
  const oneLine = serviceW + textWidth(rest, 500, S.h1) <= f.width
  const titleH = oneLine || !rest ? h1H : h1H * 2

  const subH = Math.round(S.sub * 1.55 * 10) / 10
  const occasion = rs.title.trim()
  const church = rs.church.trim()
  const sep = '  ·  '
  const occasionW = textWidth(occasion, 600, S.sub)
  const sepW = textWidth(sep, 400, S.sub)
  // The church follows the occasion when there's room, and goes under it when there isn't.
  const together = !!occasion && !!church && occasionW + sepW + textWidth(church, 400, S.sub) <= f.width
  const occasionLines = occasion ? wrapText(occasion, 600, S.sub, f.width) : []
  const churchLines = church && !together ? wrapText(church, 400, S.sub, f.width) : []
  const runs = `Runsheet · Runs ${formatRange(times.first, times.last)}`
  const h = titleH + 4 + (occasionLines.length + churchLines.length + 1) * subH + 14

  return {
    kind: 'header',
    h,
    draw: (ctx, x, y) => {
      drawLine(ctx, service, x, y, h1H, font(700, S.h1), S.h1, C.ink)
      if (rest && oneLine) drawLine(ctx, rest, x + serviceW, y, h1H, font(500, S.h1), S.h1, C.ink)
      else if (rest) drawLine(ctx, date, x, y + h1H, h1H, font(500, S.h1), S.h1, C.ink)
      let at = y + titleH + 4
      const line = (text: string, weight: number, color: string, dx = 0) =>
        drawLine(ctx, text, x + dx, at, subH, font(weight, S.sub), S.sub, color)
      if (together) line(sep + church, 400, C.muted, occasionW)
      for (const l of occasionLines) {
        line(l, 600, C.ink)
        at += subH
      }
      for (const l of [...churchLines, runs]) {
        line(l, 400, C.muted)
        at += subH
      }
    },
  }
}

/* ---- column heads (every page) ------------------------------------------------ */

const headName = (name: string, i: number) => name.trim() || `Column ${i + 1}`

function columnHeads(rs: Runsheet, f: Frame): Block {
  const lineH = Math.round(S.head * 1.2 * 10) / 10
  const names = rs.columns.map((c, i) => capsWrap(headName(c.name, i), S.head, f.cellW[i]))
  const lines = Math.max(1, ...names.map((n) => n.length))
  const top = 5
  return {
    kind: 'heads',
    h: top + lines * lineH + 5,
    draw: (ctx, x, y) => {
      // They all stand on the line under them.
      const at = (up: number) => y + top + (lines - up) * lineH
      caps(ctx, 'Time', x + f.timeRight, at(1), lineH, S.head, C.ink, 'right')
      caps(ctx, 'Detail', x + f.detailX, at(1), lineH, S.head)
      if (f.keyX !== null) caps(ctx, 'Key', x + f.keyX, at(1), lineH, S.head)
      names.forEach((ls, i) => ls.forEach((l, j) => caps(ctx, l, x + f.cellX[i], at(ls.length - j), lineH, S.head)))
    },
  }
}

/* ---- sections ------------------------------------------------------------------- */

/**
 * A section's band: its name, and nothing about when. On a later page it says
 * "continued"; when the service starts on its first row, it says that.
 */
function sectionBand(section: RunSection, f: Frame, says: 'continued' | 'starts' | null): Block {
  const name = section.title.trim() || 'Section'
  const lineH = lh(S.sec, 1.5, name)
  const pad = 4
  // Room after the name for "· SERVICE STARTS".
  const lines = capsWrap(name, S.sec, f.width - S.pad * 2 - (says ? 110 : 0))
  return {
    kind: 'band',
    h: lines.length * lineH + pad * 2,
    fill: 'band',
    draw: (ctx, x, y, { onBand }) => {
      const left = x + S.pad
      lines.forEach((l, i) => caps(ctx, l, left, y + pad + i * lineH, lineH, S.sec, onBand))
      if (!says) return
      const last = lines[lines.length - 1]
      const top = y + pad + (lines.length - 1) * lineH
      let at = left + capsWidth(last, S.sec) + 8
      if (says === 'continued') {
        drawLine(ctx, 'continued', at, top, lineH, font(500, S.sec), S.sec, onBand)
        return
      }
      drawLine(ctx, '·', at, top, lineH, font(700, S.sec), S.sec, onBand)
      at += textWidth('·', 700, S.sec) + 8
      caps(ctx, 'Service starts', at, top, lineH, S.sec, onBand, 'left', 0.04)
    },
  }
}

/* ---- rows ----------------------------------------------------------------------- */

const ROW_TOP = 6
/** One more than the top, for the line under the row. */
const ROW_BOTTOM = 7
const STARTS_LH = 11
const TIME_H = Math.round(S.time * 1.25 * 100) / 100

/** One line of a column's text. */
interface TextLine {
  text: string
  weight: number
  size: number
  h: number
  /** The key rides on the title's lines, in its own slot. */
  key?: string
}

function setLines(text: string, weight: number, size: number, ratio: number, width: number): TextLine[] {
  const h = lh(size, ratio, text)
  return wrapText(text, weight, size, width).map((line) => ({ text: line, weight, size, h }))
}

const cellLines = (text: string, width: number) => {
  const cell = text.replace(/\s+$/, '')
  return cell ? setLines(cell, 500, S.body, 1.45, width) : []
}

/** The title with its key beside it, then the notes. */
function detailLines(row: RunItem, titleW: number, detailW: number, keyW: number): TextLine[] {
  const title = row.title.trim()
  const lines = title ? setLines(title, 700, S.title, 1.4, titleW) : []
  const key = keyOf(row)
  if (key) {
    wrapText(key, 700, S.key, keyW).forEach((k, i) => {
      if (!lines[i]) lines.push({ text: '', weight: 700, size: S.title, h: lh(S.title, 1.4, '') })
      lines[i].key = k
    })
  }
  const notes = row.notes.replace(/\s+$/, '')
  return notes ? [...lines, ...setLines(notes, 500, S.body, 1.45, detailW)] : lines
}

const lineBaseline = (l: TextLine) => baseline(l.weight, l.size, l.h)

/** Every column's first line sits on this, measured from where the row's content starts. */
function rowBaseline(row: RunItem) {
  return Math.max(baseline(700, S.time, TIME_H), baseline(700, S.title, lh(S.title, 1.4, row.title)))
}

/** Where a column's first line box starts, to put it on the row's baseline. */
const startOf = (first: TextLine | undefined, base: number) =>
  first ? Math.max(0, base - lineBaseline(first)) : 0

/** A start time in its two parts, "10:30" and "am": the figures are set larger. */
function splitTime(minutes: number): [string, string] {
  const t = formatTime(minutes)
  return [t.slice(0, -2), t.slice(-2)]
}

/** Between the figures and "am". */
const AMPM_GAP = 1
const timeWidth = ([figures, ampm]: [string, string]) =>
  textWidth(figures, 700, S.time) + AMPM_GAP + textWidth(ampm, 700, S.ampm)

interface RowLayout {
  /** Lines of the row, measured from the row's top. */
  pieces: Piece[]
  /** The row's full height, padding and line included. */
  h: number
  song: boolean
  /** The service starts here, in the middle of a section. */
  service: boolean
}

function rowLayout(rs: Runsheet, row: RunItem, f: Frame, times: SheetTimes, service: boolean): RowLayout {
  const pieces: Piece[] = []
  let top = ROW_TOP
  if (service) {
    // SERVICE STARTS under its line, over the time.
    const words = capsWrap('Service starts', S.head, f.marginW - S.pad, 0.04)
    words.forEach((l, i) =>
      pieces.push({
        y: 6 + i * STARTS_LH,
        h: STARTS_LH,
        draw: (ctx, x, y) => caps(ctx, l, x + f.marginW, y, STARTS_LH, S.head, C.ink, 'right', 0.04),
      }),
    )
    top = 8 + words.length * STARTS_LH
  }
  const base = rowBaseline(row)

  // The margin: the start time large (am small), and the length beside it on
  // the same baseline, so a row with no notes is one line.
  const [figures, ampm] = splitTime(times.rows.get(row.id)?.start ?? rs.service)
  const len = row.minutes > 0 ? formatMinutes(row.minutes) : ''
  pieces.push({
    y: top,
    h: TIME_H,
    draw: (ctx, x, y) => {
      const right = x + f.timeRight
      ctx.fillStyle = C.ink
      ctx.textBaseline = 'alphabetic'
      ctx.textAlign = 'right'
      ctx.font = font(700, S.ampm)
      ctx.fillText(ampm, right, y + base)
      ctx.font = font(700, S.time)
      ctx.fillText(figures, right - textWidth(ampm, 700, S.ampm) - AMPM_GAP, y + base)
      if (len) {
        ctx.fillStyle = C.muted
        ctx.textAlign = 'left'
        ctx.font = font(600, S.len)
        ctx.fillText(len, right + S.lenGap, y + base)
      }
    },
  })

  const put = (lines: TextLine[], left: number) => {
    let y = top + startOf(lines[0], base)
    for (const l of lines) {
      const { text, weight, size, h, key } = l
      pieces.push({
        y,
        h,
        draw: (ctx, x, py) => {
          drawLine(ctx, text, x + left, py, h, font(weight, size), size, C.ink)
          if (!key || f.keyX === null) return
          // On the title's baseline, whatever the two sizes are.
          const ky = py + lineBaseline(l) - baseline(700, S.key, h)
          drawLine(ctx, key, x + f.keyX, ky, h, font(700, S.key), S.key, C.ink)
        },
      })
      y += h
    }
  }
  put(detailLines(row, f.titleW, f.detailW, f.keyW), f.detailX)
  rs.columns.forEach((col, i) => put(cellLines(row.cells[col.id] ?? '', f.cellW[i]), f.cellX[i]))

  const bottom = Math.max(...pieces.map((p) => p.y + p.h))
  return { pieces: pieces.sort((a, b) => a.y - b.y), h: bottom + ROW_BOTTOM, song: row.song, service }
}

const rowBlock = ({ pieces, h, song, service }: RowLayout): Block => ({
  kind: 'row',
  h,
  fill: song ? 'song' : undefined,
  service,
  draw: (ctx, x, y, colors) => {
    for (const p of pieces) p.draw(ctx, x, y + p.y, colors)
  },
})

/**
 * A row taller than a page, cut between its lines: the part that fits in
 * `avail`, and the rest, which starts its page with "continued" in the margin.
 */
function cutRow(layout: RowLayout, avail: number, f: Frame): [Block, RowLayout | null] {
  const limit = avail - ROW_BOTTOM
  const fit = layout.pieces.filter((p) => p.y + p.h <= limit)
  const rest = layout.pieces.filter((p) => p.y + p.h > limit)
  // Nothing fits at all (a single line taller than a page): place it anyway.
  if (!fit.length || !rest.length) return [rowBlock(layout), null]
  const h = Math.max(...fit.map((p) => p.y + p.h)) + ROW_BOTTOM
  const from = Math.min(...rest.map((p) => p.y))
  const word = 'continued'
  const wordH = lh(S.body, 1.45, '')
  const right = Math.max(f.timeRight, S.pad + textWidth(word, 600, S.len))
  const pieces: Piece[] = [
    {
      y: ROW_TOP,
      h: wordH,
      draw: (ctx, x, y) => {
        // On the baseline of the text beside it.
        const top = y + baseline(500, S.body, wordH) - baseline(600, S.len, wordH)
        drawLine(ctx, word, x + right, top, wordH, font(600, S.len), S.len, C.muted, 'right')
      },
    },
    ...rest.map((p) => ({ ...p, y: p.y - from + ROW_TOP })),
  ]
  const tailH = Math.max(...pieces.map((p) => p.y + p.h)) + ROW_BOTTOM
  return [rowBlock({ ...layout, pieces: fit, h }), { ...layout, pieces, h: tailH, service: false }]
}

/* ---- pagination ------------------------------------------------------------------ */

interface Placed {
  block: Block
  y: number
}

type Entry =
  | { kind: 'section'; section: RunSection; block: Block; firstRow: RowLayout | null }
  | { kind: 'row'; layout: RowLayout }

/** The least of a row worth starting at the foot of a page: its title and a line or two. */
const LEAST_PART = 64

function paginate(entries: Entry[], header: Block, heads: Block, f: Frame): Placed[][] {
  const pages: Placed[][] = []
  let placed: Placed[] = []
  let y = 0
  let rowsOnPage = 0
  let section: RunSection | null = null

  // Everything touches: the table is one block, and its lines are shared.
  const put = (block: Block) => {
    placed.push({ block, y })
    y += block.h
  }
  const startPage = () => {
    pages.push(placed)
    placed = []
    y = 0
    rowsOnPage = 0
    put(heads)
    // A section that runs on from the page before says so.
    if (section) put(sectionBand(section, f, 'continued'))
  }

  put(header)
  put(heads)

  for (const e of entries) {
    if (e.kind === 'section') {
      const withFirst = e.block.h + (e.firstRow ? Math.min(e.firstRow.h, f.height / 2) : 0)
      // A heading never ends a page on its own.
      if (rowsOnPage && y + withFirst > f.height) {
        section = null
        startPage()
      }
      section = e.section
      put(e.block)
      continue
    }

    let layout: RowLayout | null = e.layout
    while (layout) {
      const left = f.height - y
      if (layout.h <= left) {
        put(rowBlock(layout))
        rowsOnPage++
        break
      }
      // Taller than what's left: a new page. Taller than a page anyway: it
      // fills this one, if there's room to start it, and goes on.
      const fresh = f.height - heads.h - (section ? sectionBand(section, f, 'continued').h : 0)
      if (rowsOnPage && (layout.h <= fresh || left < LEAST_PART)) {
        startPage()
        continue
      }
      const [part, rest] = cutRow(layout, left, f)
      put(part)
      rowsOnPage++
      layout = rest
      if (layout) startPage()
    }
  }
  pages.push(placed)
  return pages
}

/* ---- painting a page's table ----------------------------------------------------- */

/**
 * The page's fills, then its lines, then its words. A line belongs to the edge
 * two blocks share, so it's drawn once: none beside a band, which is its own
 * edge unless it's too pale to be, and the service's line in place of a row's.
 */
function paintTable(ctx: CanvasRenderingContext2D, placed: Placed[], f: Frame, colors: TableColors) {
  for (const { block, y } of placed) {
    if (block.fill) onPixels(ctx, colors[block.fill], (px, py) => [px(0), py(y), px(f.width), py(y + block.h)])
  }

  // Down between the columns, through every run of rows from band to band.
  const columnLines = [f.detailX, ...f.cellX].map((x) => x - S.pad)
  let from: number | null = null
  placed.forEach(({ block, y }, i) => {
    const ruled = block.kind === 'heads' || block.kind === 'row'
    if (!ruled) return
    from ??= y
    const next = placed[i + 1]?.block
    if (next && next.kind !== 'band') return
    const top = from
    from = null
    for (const x of columnLines) {
      onPixels(ctx, colors.line, (px, py, thick) => [px(x), py(top), px(x) + thick(1), py(y + block.h)])
    }
  })

  placed.forEach(({ block, y }, i) => {
    if (block.kind === 'header') return
    const next = placed[i + 1]?.block
    const bands = Number(block.kind === 'band') + Number(next?.kind === 'band')
    // Two bands touching (a section with no rows yet) still need one between them.
    if ((bands !== 1 || colors.bandRuled) && !next?.service) lineAbove(ctx, y + block.h, f.width, colors.line)
    if (block.service) lineBelow(ctx, y, f.width, 1.5, C.ink)
  })

  for (const { block, y } of placed) block.draw(ctx, 0, y, colors)
}

/* ---- public API ------------------------------------------------------------------- */

function allText(rs: Runsheet): string {
  const bits = [
    rs.title,
    rs.church,
    'Runsheet Runs service TIME DETAIL KEY SERVICE STARTS continued 0123456789 · – am pm min h',
    ...rs.columns.map((c) => c.name),
  ]
  for (const r of rs.rows) {
    bits.push(r.title)
    if (r.kind === 'item') bits.push(r.key, r.notes, ...Object.values(r.cells))
  }
  return bits.join(' ')
}

/** The runsheet on pages whose text is `scale` of its full size. */
function arrange(job: Job, scale: number, tight = false) {
  const { rs, times } = job
  const f = frame(job, scale, tight)
  const anchor = anchorRow(rs)
  const entries: Entry[] = []
  rs.rows.forEach((row, i) => {
    if (row.kind === 'section') {
      const starts = !!anchor && rs.rows[i + 1]?.id === anchor.id
      entries.push({ kind: 'section', section: row, block: sectionBand(row, f, starts ? 'starts' : null), firstRow: null })
      return
    }
    // The service's line, unless the section's band already says it.
    const service = row.id === anchor?.id && rs.rows[i - 1]?.kind !== 'section'
    const layout = rowLayout(rs, row, f, times, service)
    const before = entries[entries.length - 1]
    if (before?.kind === 'section') before.firstRow = layout
    entries.push({ kind: 'row', layout })
  })
  return { f, scale, pages: paginate(entries, headerBlock(rs, times, f), columnHeads(rs, f), f) }
}

/**
 * Portrait: one page if it can be. At full size with the usual columns, then
 * with the columns trading width, then with the largest text down to FIT_FLOOR
 * that does it. The type sizes don't change for that: the page is laid out
 * that much larger and drawn that much smaller.
 */
function fitPortrait(job: Job) {
  const fits = (sheet: ReturnType<typeof arrange>) => sheet.pages.length === 1
  const usual = arrange(job, 1)
  if (fits(usual)) return usual
  const full = arrange(job, 1, true)
  if (fits(full)) return full
  // The floor first: a sheet that's too long even there is settled at once.
  const smallest = arrange(job, FIT_FLOOR / 100, true)
  if (!fits(smallest)) return full.pages.length < usual.pages.length ? full : usual
  for (let percent = 99; percent > FIT_FLOOR; percent--) {
    const sheet = arrange(job, percent / 100, true)
    if (fits(sheet)) return sheet
  }
  return smallest
}

/** The runsheet as A4 pages in the user's colours, laid out once; `paint` draws any page at any scale. */
export async function layoutRunsheet(rs: Runsheet, page: RunsheetPage, chosen: RunsheetColors): Promise<SheetLayout> {
  await ensureFonts(allText(rs))
  const colors = tableColors(chosen)
  const job: Job = { rs, page, times: computeTimes(rs), heights: columnHeights(rs) }
  const sheet = page === 'portrait' ? fitPortrait(job) : arrange(job, 1)
  const { f, scale: textScale, pages } = sheet
  const { width, height, padTop, padX, padBottom } = PAPER[page]
  const total = pages.length

  const paint = (i: number, scale: number, run?: PageRun) => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.scale(canvas.width / width, canvas.height / height)
    ctx.fillStyle = C.paper
    ctx.fillRect(0, 0, width, height)

    ctx.save()
    ctx.translate(padX, padTop)
    ctx.scale(textScale, textScale)
    paintTable(ctx, pages[i], f, colors)
    ctx.restore()

    // The running foot, always at its own size: which service and Sunday on
    // the left, the folio on the right.
    const footH = 16
    const fy = height - padBottom + (padBottom - footH) / 2
    const date = longDate(rs.date)
    const left = [`${formatTime(rs.service)} service`, date, 'Runsheet'].filter(Boolean).join(' · ')
    drawLine(ctx, left, padX, fy, footH, font(400, FOOT_SIZE), FOOT_SIZE, C.muted)
    const folio = run ?? { page: i + 1, total }
    if (folio.total > 1) {
      drawLine(ctx, `${folio.page} / ${folio.total}`, width - padX, fy, footH, font(600, FOOT_SIZE), FOOT_SIZE, C.muted, 'right')
    }
    return canvas
  }

  return { format: 'a4', pageCount: total, pageSize: () => ({ width, height }), textScale, paint }
}
