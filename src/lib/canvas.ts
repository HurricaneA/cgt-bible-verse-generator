import {
  CONFIG,
  TITLE_PX,
  ptToPx,
  DEFAULT_SETTINGS,
} from './config'
import type { RenderSettings } from './config'
import type { VerseData, BookInfo, GeneratedPage } from '../types'

// Auto-shrink stops here; a smaller size is only used when it was chosen.
const MIN_VERSE_PX = 36

const VERSE_WORD_SPACING = '8px'

/** #rrggbb -> rgba(...) with the given alpha (for the separator / page number). */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

export const TAMIL_FONT = `'Tharmini', sans-serif`
// A system face, so the canvas never races a webfont: only Tharmini is
// explicitly awaited before rendering. Shared by the title and the page number
// so all English text on a slide is set in one face.
const ENGLISH_FONT = `Arial, Helvetica, sans-serif`

export function wrapText(
  text: string,
  maxWidth: number,
  ctx: CanvasRenderingContext2D,
): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let current = words[0]
  for (let i = 1; i < words.length; i++) {
    const test = current + ' ' + words[i]
    if (ctx.measureText(test).width > maxWidth) {
      lines.push(current)
      current = words[i]
    } else {
      current = test
    }
  }
  lines.push(current)
  return lines
}

/** The space for verses: the first line's baseline, and the height from there to the bottom margin. */
function verseArea(settings: RenderSettings): { top: number; height: number } {
  const top = settings.versePlacement === 'fixed' ? settings.verseStartY : CONFIG.verseStartY
  return { top, height: CONFIG.canvasHeight - CONFIG.marginBottom - top }
}

function paginateVerses(
  verses: VerseData[],
  ctx: CanvasRenderingContext2D,
  maxTextWidth: number,
  areaH: number,
  settings: RenderSettings,
): VerseData[][] {
  const versePx = ptToPx(settings.verseFontPt)
  ctx.font = `bold ${versePx}px ${TAMIL_FONT}`
  const lineH = ptToPx(settings.lineSpacingPt)
  const verseGap = Math.round(versePx * 0.5)
  // The gap after a slide's last verse is blank, so from a fixed start it takes
  // no room. Centred slides still count it, so their splits don't change.
  const lastGap = settings.versePlacement === 'fixed' ? verseGap : 0
  const pages: VerseData[][] = []
  let page: VerseData[] = []
  let y = 0

  for (const v of verses) {
    const lines = wrapText(`${v.verse}. ${v.text}`, maxTextWidth, ctx)
    const h = lines.length * lineH + verseGap
    if (y + h - lastGap > areaH && page.length > 0) {
      pages.push(page)
      page = []
      y = 0
    }
    page.push(v)
    y += h
  }
  if (page.length > 0) pages.push(page)
  return pages
}

// Returns the largest font size at which all verses on a page fit within areaH.
// Handles the case where a single long verse won't fit at the chosen font by scaling down.
function computePageFontPx(
  verses: VerseData[],
  ctx: CanvasRenderingContext2D,
  maxW: number,
  lineSpacingPt: number,
  verseFontPt: number,
  areaH: number,
): number {
  const chosenPx = ptToPx(verseFontPt)
  const minPx = Math.min(MIN_VERSE_PX, chosenPx)
  for (let fontPx = chosenPx; fontPx >= minPx; fontPx -= 2) {
    const lineH = ptToPx(lineSpacingPt)
    const verseGap = Math.round(fontPx * 0.5)
    ctx.font = `bold ${fontPx}px ${TAMIL_FONT}`
    let h = 0
    for (const v of verses) {
      h += wrapText(`${v.verse}. ${v.text}`, maxW, ctx).length * lineH + verseGap
    }
    h -= verseGap
    if (h <= areaH) return fontPx
  }
  return minPx
}

function renderCanvas(
  canvas: HTMLCanvasElement,
  verses: VerseData[],
  page: number,
  totalPages: number,
  bookInfo: BookInfo,
  fontPx: number,
  settings: RenderSettings,
): void {
  const ctx = canvas.getContext('2d')!
  const { canvasWidth, canvasHeight } = CONFIG
  const maxW = canvasWidth - CONFIG.marginLeft - CONFIG.marginRight
  const centerX = Math.round(canvasWidth / 2)
  const lineH = ptToPx(settings.lineSpacingPt)
  const verseGap = Math.round(fontPx * 0.5)

  // Per-page verse range: show only the verses actually on this page
  const pageStart = verses[0].verse
  const pageEnd = verses[verses.length - 1].verse
  const verseRange = pageStart === pageEnd ? `${pageStart}` : `${pageStart}-${pageEnd}`

  // Background
  ctx.fillStyle = settings.bgColor
  ctx.fillRect(0, 0, canvasWidth, canvasHeight)

  // Separator — spans the verse text area width, a fixed gap above the title
  const sepY = settings.titleY - CONFIG.sepAboveTitle
  ctx.strokeStyle = withAlpha(settings.textColor, 0.35)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(CONFIG.marginLeft, sepY)
  ctx.lineTo(canvasWidth - CONFIG.marginRight, sepY)
  ctx.stroke()

  // Title: Tamil left, English right — inset further than verse text.
  // Inset, font size and vertical position are user-configurable.
  const titlePx = ptToPx(settings.titleFontPt)
  ctx.fillStyle = settings.textColor
  ctx.textAlign = 'left'
  ctx.wordSpacing = '6px'
  ctx.font = `bold ${titlePx}px ${TAMIL_FONT}`
  ctx.fillText(
    `${bookInfo.tamilBook} ${bookInfo.chapter}:${verseRange}`,
    settings.titleInset,
    settings.titleY,
  )
  ctx.font = `${titlePx}px ${ENGLISH_FONT}`
  const engTitle = `${bookInfo.englishBook} ${bookInfo.chapter}:${verseRange}`
  ctx.fillText(
    engTitle,
    canvasWidth - settings.titleInset - ctx.measureText(engTitle).width,
    settings.titleY,
  )

  const area = verseArea(settings)
  let y = area.top
  ctx.font = `bold ${fontPx}px ${TAMIL_FONT}`
  if (settings.versePlacement === 'centred') {
    // Measure verse block height for vertical centering
    let blockH = 0
    for (const v of verses) {
      blockH += wrapText(`${v.verse}. ${v.text}`, maxW, ctx).length * lineH + verseGap
    }
    blockH -= verseGap
    y += Math.max(0, Math.floor((area.height - blockH) / 2))
  }

  // Draw verses — bold, centered
  ctx.fillStyle = settings.textColor
  ctx.textAlign = 'center'
  ctx.wordSpacing = VERSE_WORD_SPACING
  for (const v of verses) {
    const lines = wrapText(`${v.verse}. ${v.text}`, maxW, ctx)
    for (const line of lines) {
      ctx.fillText(line, centerX, y)
      y += lineH
    }
    y += verseGap
  }

  // Page indicator
  if (totalPages > 1) {
    ctx.textAlign = 'right'
    ctx.wordSpacing = '0px'
    ctx.font = `bold ${TITLE_PX}px ${ENGLISH_FONT}`
    ctx.fillStyle = withAlpha(settings.textColor, 0.45)
    ctx.fillText(
      `${page} / ${totalPages}`,
      canvasWidth - CONFIG.titleMarginRight,
      canvasHeight - 40,
    )
  }
}

export function createPages(
  verses: VerseData[],
  bookInfo: BookInfo,
  settings: RenderSettings = DEFAULT_SETTINGS,
): GeneratedPage[] {
  const tmp = document.createElement('canvas')
  tmp.width = CONFIG.canvasWidth
  tmp.height = CONFIG.canvasHeight
  const tmpCtx = tmp.getContext('2d')!

  // From a fixed start the text can run right down to the margin, so it's
  // measured with the word spacing it's drawn with. Centred slides are measured
  // without it, as they always have been, so their splits don't change.
  if (settings.versePlacement === 'fixed') tmpCtx.wordSpacing = VERSE_WORD_SPACING

  const maxW = CONFIG.canvasWidth - CONFIG.marginLeft - CONFIG.marginRight
  const areaH = verseArea(settings).height
  const pages = paginateVerses(verses, tmpCtx, maxW, areaH, settings)

  return pages.map((pageVerses, i) => {
    const fontPx = computePageFontPx(
      pageVerses,
      tmpCtx,
      maxW,
      settings.lineSpacingPt,
      settings.verseFontPt,
      areaH,
    )
    const canvas = document.createElement('canvas')
    canvas.width = CONFIG.canvasWidth
    canvas.height = CONFIG.canvasHeight
    renderCanvas(canvas, pageVerses, i + 1, pages.length, bookInfo, fontPx, settings)
    return {
      canvas,
      dataUrl: canvas.toDataURL('image/png'),
      startVerse: pageVerses[0].verse,
      endVerse: pageVerses[pageVerses.length - 1].verse,
    }
  })
}
