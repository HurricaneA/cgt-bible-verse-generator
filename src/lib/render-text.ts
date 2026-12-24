/*
 * What every printed sheet shares: the page sizes and export scales, the
 * black-and-white palette, the face, and the canvas text helpers (wrapping,
 * drawing a line in its box, small capitals). The MD checklist, the chord
 * sheets and the runsheet all draw with these, so their pages match.
 *
 * Text is drawn as text at the output resolution, never captured from the
 * DOM, so it stays sharp at 300 DPI. A layout is made once in CSS-px units;
 * `paint(i, scale)` then rasterises any page at any scale, which keeps the
 * on-screen preview identical to the exported file.
 */

import { isTamil } from './checklist'

export type SheetFormat = 'a4' | 'phone'

/** Export scales: A4 at exactly 300 DPI, phone at 3× (1200 px wide). */
export const EXPORT_SCALE: Record<SheetFormat, number> = { a4: 300 / 96, phone: 3 }

/** A4 at 96 DPI, in CSS px: every A4 page, checklist or chord sheet, is this size. */
export const A4_PX = { width: 794, height: 1123 }

// The song book's page, in black and white so a photocopy loses nothing: the
// light page tokens (tokens.css). The sheet is paper: it ignores the UI theme.
// Only the runsheet adds colour, the user's to choose, for its section bands,
// song rows and lines (runsheet-colors.ts).
export const C = {
  paper: '#ffffff',
  ink: '#111111',
  muted: '#555555',
  rule: '#d6d6d6',
}

// The UI's own face: Hind Madurai sets the Latin and the Tamil alike.
const FAMILY = `"Hind Madurai", system-ui, -apple-system, "Segoe UI", sans-serif`
export const font = (weight: number, size: number, italic = false) =>
  `${italic ? 'italic ' : ''}${weight} ${size}px ${FAMILY}`

/** Small capitals are set as tracked capitals. */
export const SMALL_CAPS_TRACK = 0.08

/** The running foot's size, shared by every sheet's pages. */
export const FOOT_SIZE = 10

/* ---- pages ---------------------------------------------------------------- */

/** Where a page sits in the whole send, for its folio ("2 / 3"). */
export interface PageRun {
  page: number
  total: number
}

export interface SheetLayout {
  format: SheetFormat
  pageCount: number
  /** CSS-px size of a page; multiply by the scale for pixels. */
  pageSize: (i: number) => { width: number; height: number }
  /** The text's size against its full size (1), for a sheet that shrinks to fit a page. */
  textScale?: number
  /** `run` numbers the page in the whole export; without it, in this layout. */
  paint: (i: number, scale: number, run?: PageRun) => HTMLCanvasElement
}

/* ---- text helpers --------------------------------------------------------- */

let measurer: CanvasRenderingContext2D | null = null
/** A canvas context for measuring only. */
export function measureCtx(): CanvasRenderingContext2D {
  if (!measurer) measurer = document.createElement('canvas').getContext('2d')!
  return measurer
}

/** Letter spacing on a canvas, where the browser has it (measured the same way it's drawn). */
export function track(ctx: CanvasRenderingContext2D, em: number, size: number) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = em ? `${Math.round(em * size * 100) / 100}px` : '0px'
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
export function lineHeight(size: number, text: string) {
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
export function drawLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  top: number,
  lineH: number,
  f: string,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  tracking = 0,
) {
  const m = metrics(ctx, f, size)
  ctx.font = f
  track(ctx, tracking, size)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, x, top + (lineH - (m.asc + m.desc)) / 2 + m.asc)
  track(ctx, 0, size)
}

/** Text set as small capitals (tracked capitals), wrapped to a width. */
export function capsLines(text: string, weight: number, size: number, width: number) {
  const ctx = measureCtx()
  ctx.font = font(weight, size)
  track(ctx, SMALL_CAPS_TRACK, size)
  const lines = wrapLines(ctx, text.toUpperCase(), width)
  track(ctx, 0, size)
  return lines
}

/** A horizontal rule, `h` px thick. */
export function rule(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, h = 1, color = C.rule) {
  ctx.fillStyle = color
  ctx.fillRect(x1, y, x2 - x1, h)
}

/**
 * The fonts must be in memory before the first fillText, or the canvas
 * silently draws in a fallback face. Passing the real text pulls in exactly
 * the unicode-range subsets it needs (Tamil included). Gives up after a few
 * seconds offline and draws with the system face instead.
 */
export async function ensureFonts(sampleText: string) {
  if (!document.fonts?.load) return
  const loads = [400, 500, 600, 700].flatMap((w) => [
    document.fonts.load(font(w, 16), sampleText),
    document.fonts.load(font(w, 16, true), sampleText),
  ])
  await Promise.race([Promise.allSettled(loads), new Promise((r) => setTimeout(r, 3000))])
  metricsCache.clear()
}
