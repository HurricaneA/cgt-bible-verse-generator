/*
 * Draws a runsheet as landscape A4 pages, for the PDF and the PNGs the teams
 * read at the sound desk or in WhatsApp. The prototype is the mock's print
 * page (.impeccable/mocks/runsheet/print.html).
 *
 * - Page 1 opens with which service and which Sunday, the occasion and the
 *   church, and when it runs.
 * - The column heads repeat at the top of every page.
 * - A section is a 3px rule with its name in small capitals and its range;
 *   one that runs on to the next page reads "WORSHIP continued".
 * - The row that starts the service carries a 1.5px rule across the page and
 *   SERVICE STARTS over its time; when it's the first row of its section, the
 *   words go on the section's line instead.
 * - A row is one line, as on screen: the length beside its start time in the
 *   margin, then the title. Notes wrap below the title; text never shrinks to
 *   fit a page.
 * - A song's key follows its title. Notes and cells keep their line breaks.
 * - Rows never split across a page unless one is taller than a page; then it
 *   splits at a line and goes on with "continued".
 *
 * Black and white only (the Photocopy Rule), in Hind Madurai, drawn as text
 * at the output resolution like every sheet (render-text.ts).
 */

import { isTamil, longDate } from './checklist'
import { anchorRow, type RunItem, type RunSection, type Runsheet } from './runsheet'
import { computeTimes, formatMinutes, formatRange, formatTime, sectionSpan, type SheetTimes } from './runsheet-time'
import {
  C,
  FOOT_SIZE,
  SMALL_CAPS_TRACK,
  drawLine,
  ensureFonts,
  font,
  measureCtx,
  rule,
  track,
  wrapLines,
  type PageRun,
  type SheetLayout,
} from './render-text'

/** Landscape A4 at 96 DPI, in CSS px; the export scales it to 300 DPI. */
export const LANDSCAPE_PX = { width: 1123, height: 794 }

/** Landscape A4 in PDF points. */
export const LANDSCAPE_PT = { width: 841.89, height: 595.28 }

const S = {
  padTop: 40,
  padX: 48,
  padBottom: 52,
  /** The start time's part of the margin; the length follows it on its line. */
  timeW: 64,
  lenGap: 7,
  gap: 12,
  /** Detail's share against each team column's 1. */
  detailFr: 2.4,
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

const CONTENT_W = LANDSCAPE_PX.width - S.padX * 2
const CONTENT_H = LANDSCAPE_PX.height - S.padTop - S.padBottom

/* ---- blocks ---------------------------------------------------------------- */

type Draw = (ctx: CanvasRenderingContext2D, x: number, y: number) => void

interface Block {
  h: number
  draw: Draw
}

/** A line of a row, so a row taller than a page can be cut between lines. */
interface Piece {
  y: number
  h: number
  draw: Draw
}

interface Frame {
  /** The margin column: the time, then the length (as wide as the sheet's longest). */
  margin: number
  detailX: number
  detailW: number
  cellX: number[]
  cellW: number
}

function frame(rs: Runsheet): Frame {
  const lengths = rs.rows.flatMap((r) => (r.kind === 'item' && r.minutes > 0 ? [formatMinutes(r.minutes)] : []))
  const lenW = Math.max(textWidth('10 min', 600, S.len), ...lengths.map((l) => textWidth(l, 600, S.len)))
  const margin = S.timeW - 3 + S.lenGap + Math.ceil(lenW) + 3
  const columns = rs.columns.length
  const detailX = margin + S.gap
  if (!columns) return { margin, detailX, detailW: CONTENT_W - detailX, cellX: [], cellW: 0 }
  const free = CONTENT_W - margin - (columns + 1) * S.gap
  const fr = free / (S.detailFr + columns)
  const detailW = fr * S.detailFr
  const cellX = Array.from({ length: columns }, (_, i) => detailX + detailW + S.gap + i * (fr + S.gap))
  return { margin, detailX, detailW, cellX, cellW: fr }
}

/** A text's line height: Tamil's tall vowel signs get more room. */
const lh = (size: number, ratio: number, text: string) =>
  Math.round(size * (isTamil(text) ? Math.max(ratio, 1.7) : ratio) * 10) / 10

/** Tracked small capitals in one line, left or right aligned; returns its width. */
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
  weight = 700,
) {
  drawLine(ctx, text.toUpperCase(), x, top, lineH, font(weight, size), size, color, align, tracking)
}

function capsWidth(text: string, size: number, tracking = SMALL_CAPS_TRACK, weight = 700) {
  const ctx = measureCtx()
  ctx.font = font(weight, size)
  track(ctx, tracking, size)
  const w = ctx.measureText(text.toUpperCase()).width
  track(ctx, 0, size)
  return w
}

/** Caps wrapped to a width, for "SERVICE STARTS" in the narrow margin. */
function capsWrap(text: string, size: number, width: number, tracking: number) {
  const ctx = measureCtx()
  ctx.font = font(700, size)
  track(ctx, tracking, size)
  const lines = wrapLines(ctx, text.toUpperCase(), width)
  track(ctx, 0, size)
  return lines
}

function textWidth(text: string, weight: number, size: number) {
  const ctx = measureCtx()
  ctx.font = font(weight, size)
  return ctx.measureText(text).width
}

function wrapText(text: string, weight: number, size: number, width: number) {
  const ctx = measureCtx()
  ctx.font = font(weight, size)
  return wrapLines(ctx, text, width)
}

/* ---- the header (page 1) ----------------------------------------------------- */

function headerBlock(rs: Runsheet, times: SheetTimes): Block {
  const service = `${formatTime(rs.service)} service`
  const date = longDate(rs.date)
  const h1H = Math.round(S.h1 * 1.2 * 10) / 10
  const rest = date ? ` · ${date}` : ''
  // The date goes under the service when the two don't fit one line.
  const oneLine = textWidth(service, 700, S.h1) + textWidth(rest, 500, S.h1) <= CONTENT_W
  const titleH = oneLine || !rest ? h1H : h1H * 2

  const subH = Math.round(S.sub * 1.55 * 10) / 10
  const occasion = rs.title.trim()
  const church = rs.church.trim()
  const subLine = occasion || church
  const runs = `Runsheet · Runs ${formatRange(times.first, times.last)}`
  const h = titleH + 4 + (subLine ? subH : 0) + subH + 18

  return {
    h,
    draw: (ctx, x, y) => {
      drawLine(ctx, service, x, y, h1H, font(700, S.h1), S.h1, C.ink)
      if (rest) {
        const sw = textWidth(service, 700, S.h1)
        if (oneLine) drawLine(ctx, rest, x + sw, y, h1H, font(500, S.h1), S.h1, C.ink)
        else drawLine(ctx, date, x, y + h1H, h1H, font(500, S.h1), S.h1, C.ink)
      }
      let at = y + titleH + 4
      if (subLine) {
        let sx = x
        if (occasion) {
          drawLine(ctx, occasion, sx, at, subH, font(600, S.sub), S.sub, C.ink)
          sx += textWidth(occasion, 600, S.sub)
        }
        if (occasion && church) {
          const sep = '  ·  '
          drawLine(ctx, sep, sx, at, subH, font(400, S.sub), S.sub, C.muted)
          sx += textWidth(sep, 400, S.sub)
        }
        if (church) drawLine(ctx, church, sx, at, subH, font(400, S.sub), S.sub, C.muted)
        at += subH
      }
      drawLine(ctx, runs, x, at, subH, font(400, S.sub), S.sub, C.muted)
    },
  }
}

/* ---- column heads (every page) ------------------------------------------------ */

function columnHead(rs: Runsheet, f: Frame): Block {
  const lineH = Math.round(S.head * 1.2 * 10) / 10
  const names = rs.columns.map((c, i) => capsWrap(c.name.trim() || `Column ${i + 1}`, S.head, f.cellW, SMALL_CAPS_TRACK))
  const lines = Math.max(1, ...names.map((n) => n.length))
  const h = lines * lineH + 5
  return {
    h,
    draw: (ctx, x, y) => {
      caps(ctx, 'Time', x + S.timeW, y, lineH, S.head, C.ink, 'right')
      caps(ctx, 'Detail', x + f.detailX, y, lineH, S.head)
      names.forEach((ls, i) =>
        ls.forEach((l, j) => caps(ctx, l, x + f.cellX[i], y + j * lineH, lineH, S.head)),
      )
      rule(ctx, x + f.detailX, x + CONTENT_W, y + h - 1, 1)
    },
  }
}

/* ---- sections ------------------------------------------------------------------- */

const SEC_LINE = Math.round(S.sec * 1.5 * 10) / 10
const SEC_H = 3 + 5 + SEC_LINE

/** A section's heading: its name, then its range, or "continued" on a later page. */
function sectionBlock(name: string, range: string, starts: boolean): Block {
  const title = name.trim() || 'Section'
  return {
    h: SEC_H,
    draw: (ctx, x, y) => {
      rule(ctx, x, x + CONTENT_W, y, 3, C.ink)
      const top = y + 3 + 5
      caps(ctx, title, x, top, SEC_LINE, S.sec)
      let at = x + capsWidth(title, S.sec) + 10
      drawLine(ctx, range, at, top, SEC_LINE, font(400, S.sec), S.sec, C.muted, 'left', 0.02)
      if (!starts) return
      // The service starts on this section's first row: said on its line.
      at += textWidth(range, 400, S.sec) + 1
      drawLine(ctx, '  ·  ', at, top, SEC_LINE, font(400, S.sec), S.sec, C.muted)
      at += textWidth('  ·  ', 400, S.sec)
      caps(ctx, 'Service starts', at, top, SEC_LINE, S.head, C.ink, 'left', 0.04)
    },
  }
}

/* ---- rows ----------------------------------------------------------------------- */

const ROW_TOP = 6
const ROW_BOTTOM = 7
/** SERVICE STARTS over the anchor row's time: its lines, and where the row's content starts under them. */
const startsLines = (f: Frame) => capsWrap('Service starts', S.head, f.margin - 3, 0.04)
const STARTS_LH = 11
const anchorTop = (f: Frame) => 8 + startsLines(f).length * STARTS_LH
const TIME_H = Math.round(S.time * 1.25 * 100) / 100
const LEN_H = Math.round(S.len * 1.2 * 100) / 100

interface RowLayout {
  /** Lines of the row, measured from the row's top. */
  pieces: Piece[]
  /** The row's full height, padding included. */
  h: number
  /** Where its content starts (below the service line on the anchor row). */
  top: number
}

function rowLayout(rs: Runsheet, row: RunItem, f: Frame, times: SheetTimes, anchorMid: boolean): RowLayout {
  const top = anchorMid ? anchorTop(f) : ROW_TOP
  const pieces: Piece[] = []

  // The margin: the start time large (am small), and the length beside it on
  // the same baseline, so a row with no notes is one line.
  const start = formatTime(times.rows.get(row.id)?.start ?? rs.service)
  const num = start.slice(0, -2)
  const ampm = start.slice(-2)
  const len = row.minutes > 0 ? formatMinutes(row.minutes) : ''
  pieces.push({
    y: top,
    h: TIME_H,
    draw: (ctx, x, y) => {
      const right = x + S.timeW - 3
      const aw = textWidth(ampm, 700, S.ampm)
      // "am" sits on the figures' baseline, after them.
      const base = y + TIME_H * 0.8
      ctx.fillStyle = C.ink
      ctx.textBaseline = 'alphabetic'
      ctx.textAlign = 'right'
      ctx.font = font(700, S.ampm)
      ctx.fillText(ampm, right, base)
      ctx.font = font(700, S.time)
      ctx.save()
      // Tabular figures, so the times line up down the margin.
      ;(ctx as CanvasRenderingContext2D & { fontVariantNumeric?: string }).fontVariantNumeric = 'tabular-nums'
      ctx.fillText(num, right - aw - 1, base)
      ctx.restore()
      if (len) {
        ctx.fillStyle = C.muted
        ctx.textAlign = 'left'
        ctx.font = font(600, S.len)
        ctx.fillText(len, right + S.lenGap, base)
      }
    },
  })

  // The detail: the title, the key after it, then the notes.
  const title = row.title.trim()
  const titleLH = lh(S.title, 1.4, title)
  const key = row.song && row.key.trim() ? `Key ${row.key.trim()}` : ''
  const keyW = key ? textWidth(key, 700, S.key) : 0
  const titleLines = title ? wrapText(title, 700, S.title, f.detailW) : []
  let y = top
  titleLines.forEach((line, i) => {
    const last = i === titleLines.length - 1
    pieces.push({
      y,
      h: titleLH,
      draw: (ctx, x, py) => {
        drawLine(ctx, line, x + f.detailX, py, titleLH, font(700, S.title), S.title, C.ink)
        if (last && key && textWidth(line, 700, S.title) + 8 + keyW <= f.detailW) {
          const kx = x + f.detailX + textWidth(line, 700, S.title) + 8
          drawLine(ctx, key, kx, py, titleLH, font(700, S.key), S.key, C.ink)
        }
      },
    })
    y += titleLH
  })
  const lastLine = titleLines[titleLines.length - 1] ?? ''
  const keyFits = !!titleLines.length && textWidth(lastLine, 700, S.title) + 8 + keyW <= f.detailW
  if (key && !keyFits) {
    pieces.push({
      y,
      h: titleLH,
      draw: (ctx, x, py) => drawLine(ctx, key, x + f.detailX, py, titleLH, font(700, S.key), S.key, C.ink),
    })
    y += titleLH
  }
  const notes = row.notes.replace(/\s+$/, '')
  if (notes) {
    const noteLH = lh(S.body, 1.45, notes)
    y += 1
    for (const line of wrapText(notes, 500, S.body, f.detailW)) {
      pieces.push({
        y,
        h: noteLH,
        draw: (ctx, x, py) => drawLine(ctx, line, x + f.detailX, py, noteLH, font(500, S.body), S.body, C.ink),
      })
      y += noteLH
    }
  }

  // One cell per team column.
  rs.columns.forEach((col, i) => {
    const text = (row.cells[col.id] ?? '').replace(/\s+$/, '')
    if (!text) return
    const cellLH = lh(S.body, 1.45, text)
    let cy = top + 1
    for (const line of wrapText(text, 500, S.body, f.cellW)) {
      const at = cy
      pieces.push({
        y: at,
        h: cellLH,
        draw: (ctx, x, py) => drawLine(ctx, line, x + f.cellX[i], py, cellLH, font(500, S.body), S.body, C.ink),
      })
      cy += cellLH
    }
  })

  const bottom = Math.max(top + TIME_H, ...pieces.map((p) => p.y + p.h))
  return { pieces: pieces.sort((a, b) => a.y - b.y), h: bottom + ROW_BOTTOM, top }
}

/** The service line and its words, drawn on the anchor row when it falls mid-section. */
function drawServiceLine(ctx: CanvasRenderingContext2D, x: number, y: number, f: Frame) {
  ctx.fillStyle = C.ink
  ctx.fillRect(x, y, CONTENT_W, 1.5)
  startsLines(f).forEach((l, i) =>
    caps(ctx, l, x + f.margin - 3, y + 5 + i * STARTS_LH, STARTS_LH, S.head, C.ink, 'right', 0.04),
  )
}

/** A row's hairline: across the table, but not the margin. */
const hairline = (ctx: CanvasRenderingContext2D, x: number, y: number, f: Frame) =>
  rule(ctx, x + f.detailX, x + CONTENT_W, y, 1)

function rowBlock(layout: RowLayout, f: Frame, anchorMid: boolean): Block {
  return {
    h: layout.h,
    draw: (ctx, x, y) => {
      if (anchorMid) drawServiceLine(ctx, x, y, f)
      for (const p of layout.pieces) p.draw(ctx, x, y + p.y)
      hairline(ctx, x, y + layout.h - 1, f)
    },
  }
}

/**
 * A row taller than a page, cut between its lines: the part that fits in
 * `avail`, and the rest, which starts its page with "continued" in the margin.
 */
function cutRow(layout: RowLayout, avail: number, f: Frame, anchorMid: boolean, first: boolean): [Block, RowLayout | null] {
  const limit = avail - ROW_BOTTOM
  const fit = layout.pieces.filter((p) => p.y + p.h <= limit)
  const rest = layout.pieces.filter((p) => p.y + p.h > limit)
  // Nothing fits at all (a single line taller than a page): place it anyway.
  if (!fit.length || !rest.length) return [rowBlock(layout, f, anchorMid && first), null]
  const h = Math.max(...fit.map((p) => p.y + p.h)) + ROW_BOTTOM
  const head: Block = {
    h,
    draw: (ctx, x, y) => {
      if (anchorMid && first) drawServiceLine(ctx, x, y, f)
      for (const p of fit) p.draw(ctx, x, y + p.y)
    },
  }
  const from = Math.min(...rest.map((p) => p.y))
  const contH = LEN_H
  const moved = rest.map((p) => ({ ...p, y: p.y - from + ROW_TOP }))
  const tail: RowLayout = {
    top: ROW_TOP,
    h: Math.max(ROW_TOP + contH, ...moved.map((p) => p.y + p.h)) + ROW_BOTTOM,
    pieces: [
      {
        y: ROW_TOP,
        h: contH,
        draw: (ctx, x, y) =>
          drawLine(ctx, 'continued', x + S.timeW - 3, y, contH, font(600, S.len), S.len, C.muted, 'right'),
      },
      ...moved,
    ],
  }
  return [head, tail]
}

/* ---- pagination ------------------------------------------------------------------ */

interface Placed {
  block: Block
  y: number
}

type Entry =
  | { kind: 'section'; section: RunSection; block: Block; firstRow: RowLayout | null }
  | { kind: 'row'; layout: RowLayout; anchorMid: boolean }

function paginate(entries: Entry[], header: Block, head: Block, f: Frame): Placed[][] {
  const pages: Placed[][] = []
  let placed: Placed[] = []
  let y = 0
  let rowsOnPage = 0
  let section: RunSection | null = null

  const put = (block: Block, gap = 0) => {
    y += gap
    placed.push({ block, y })
    y += block.h
  }
  const startPage = (continued: boolean) => {
    if (placed.length) pages.push(placed)
    placed = []
    y = 0
    rowsOnPage = 0
    put(head)
    // A section that runs on from the page before says so.
    if (continued && section) put(sectionBlock(section.title, 'continued', false), 6)
  }

  put(header)
  put(head)

  for (const e of entries) {
    if (e.kind === 'section') {
      const gap = rowsOnPage || y > header.h + head.h ? 12 : 6
      const withFirst = e.block.h + (e.firstRow ? Math.min(e.firstRow.h, CONTENT_H / 2) : 0)
      // A heading never ends a page on its own.
      if (rowsOnPage && y + gap + withFirst > CONTENT_H) {
        section = null
        startPage(false)
      }
      section = e.section
      put(e.block, placed.length === 1 ? 6 : gap)
      continue
    }

    let layout: RowLayout | null = e.layout
    let first = true
    while (layout) {
      if (y + layout.h <= CONTENT_H) {
        put(rowBlock(layout, f, e.anchorMid && first))
        rowsOnPage++
        layout = null
        continue
      }
      // Taller than what's left: a new page, unless it's taller than a page
      // anyway; then it fills this one and goes on.
      const fresh = CONTENT_H - head.h - (section ? 6 + SEC_H : 0)
      if (layout.h <= fresh || !rowsOnPage) {
        if (rowsOnPage) {
          startPage(true)
          continue
        }
      }
      const [part, rest] = cutRow(layout, CONTENT_H - y, f, e.anchorMid, first)
      put(part)
      rowsOnPage++
      first = false
      layout = rest
      if (layout) startPage(true)
    }
  }
  if (placed.length) pages.push(placed)
  return pages
}

/* ---- public API ------------------------------------------------------------------- */

function allText(rs: Runsheet): string {
  const bits = [
    rs.title,
    rs.church,
    'Runsheet Runs service Time Detail Service starts continued Key 0123456789 · – am pm min h',
    ...rs.columns.map((c) => c.name),
  ]
  for (const r of rs.rows) {
    bits.push(r.title)
    if (r.kind === 'item') bits.push(r.key, r.notes, ...Object.values(r.cells))
  }
  return bits.join(' ')
}

/** The runsheet as landscape A4 pages, laid out once; `paint` draws any page at any scale. */
export async function layoutRunsheet(rs: Runsheet): Promise<SheetLayout> {
  await ensureFonts(allText(rs))
  const times = computeTimes(rs)
  const f = frame(rs)
  const anchor = anchorRow(rs)

  const entries: Entry[] = []
  let pendingSection: Extract<Entry, { kind: 'section' }> | null = null
  for (let i = 0; i < rs.rows.length; i++) {
    const row = rs.rows[i]
    if (row.kind === 'section') {
      const span = sectionSpan(rs, row.id, times)
      const next = rs.rows[i + 1]
      const startsHere = !!anchor && next?.kind === 'item' && next.id === anchor.id
      const range = span && span.end > span.start ? formatRange(span.start, span.end) : formatTime(span?.start ?? rs.service)
      pendingSection = { kind: 'section', section: row, block: sectionBlock(row.title, range, startsHere), firstRow: null }
      entries.push(pendingSection)
      continue
    }
    const prev = rs.rows[i - 1]
    // The service line, unless the section's own line already says it.
    const anchorMid = !!anchor && row.id === anchor.id && prev?.kind !== 'section'
    const layout = rowLayout(rs, row, f, times, anchorMid)
    if (pendingSection && !pendingSection.firstRow) pendingSection.firstRow = layout
    pendingSection = null
    entries.push({ kind: 'row', layout, anchorMid })
  }

  const header = headerBlock(rs, times)
  const head = columnHead(rs, f)
  const pages = paginate(entries, header, head, f)
  const total = pages.length

  const pageSize = () => ({ ...LANDSCAPE_PX })

  const paint = (i: number, scale: number, run?: PageRun) => {
    const { width, height } = LANDSCAPE_PX
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.scale(canvas.width / width, canvas.height / height)
    ctx.fillStyle = C.paper
    ctx.fillRect(0, 0, width, height)

    for (const p of pages[i]) p.block.draw(ctx, S.padX, S.padTop + p.y)

    // The running foot: which service and Sunday on the left, the folio on the right.
    const footH = 16
    const fy = height - S.padBottom + (S.padBottom - footH) / 2
    const date = longDate(rs.date)
    const left = [`${formatTime(rs.service)} service`, date, 'Runsheet'].filter(Boolean).join(' · ')
    drawLine(ctx, left, S.padX, fy, footH, font(400, FOOT_SIZE), FOOT_SIZE, C.muted)
    const folio = run ?? { page: i + 1, total }
    if (folio.total > 1) {
      drawLine(ctx, `${folio.page} / ${folio.total}`, width - S.padX, fy, footH, font(600, FOOT_SIZE), FOOT_SIZE, C.muted, 'right')
    }
    return canvas
  }

  return { format: 'a4', pageCount: total, pageSize, paint }
}
