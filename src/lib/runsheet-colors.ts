/*
 * The runsheet's three colours, and everything drawn from them. The user may
 * choose the sections' bands, the songs' rows and the table's lines; the rest
 * (the words on a band, their hover, the dark theme's shades) is worked out
 * here, for the screen and for the PDF alike, so the two can't differ.
 *
 *   tamil-bible-runsheet-colors   { band?, song?, line? }   only what was changed
 *
 * One setting for every runsheet in this browser; it isn't part of a runsheet
 * or its file. Whatever is chosen, words keep WCAG AA: 4.5:1 on a band, and on
 * a song's row 7:1 for ink, 4.5:1 for muted text and 3:1 for a field's edge.
 */

export interface RunsheetColors {
  /** A section's band. */
  band: string
  /** A song's row; white is no colour. */
  song: string
  /** The table's lines. */
  line: string
}

export const COLORS_KEY = 'tamil-bible-runsheet-colors'

/** The usual colours: the cloth, a pale tint of it, and a grey. */
export const USUAL_COLORS: RunsheetColors = { band: '#1e4d3a', song: '#dcebe2', line: '#b8b8b8' }

const PARTS = ['band', 'song', 'line'] as const
const HEX = /^#[0-9a-f]{6}$/i

export const isUsual = (c: RunsheetColors) => PARTS.every((p) => c[p] === USUAL_COLORS[p])

/** The colours chosen in this browser. One that's missing or damaged is the usual one. */
export function loadColors(): RunsheetColors {
  const colors = { ...USUAL_COLORS }
  try {
    const saved = JSON.parse(localStorage.getItem(COLORS_KEY) ?? 'null')
    for (const p of PARTS) {
      const c: unknown = saved?.[p]
      if (typeof c === 'string' && HEX.test(c)) colors[p] = c.toLowerCase()
    }
  } catch {
    /* unavailable or malformed storage */
  }
  return colors
}

/** Keeps only what differs from the usual, so a later change to those still reaches the rest. */
export function saveColors(colors: RunsheetColors) {
  const changed = PARTS.filter((p) => colors[p] !== USUAL_COLORS[p])
  try {
    if (!changed.length) localStorage.removeItem(COLORS_KEY)
    else localStorage.setItem(COLORS_KEY, JSON.stringify(Object.fromEntries(changed.map((p) => [p, colors[p]]))))
  } catch {
    /* storage full or blocked: the colours last until the page goes */
  }
}

/* ---- colour arithmetic ---------------------------------------------------- */

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG's contrast ratio, 1 to 21. */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** `a` with a share of `b` in it, 0 to 1. */
function mix(a: string, b: string, share: number) {
  const to = channels(b)
  return toHex(channels(a).map((v, i) => v + (to[i] - v) * share))
}

/** `from`, mixed toward `to` a percent at a time, and no further than `ok` needs. */
function toward(from: string, to: string, ok: (c: string) => boolean) {
  for (let percent = 0; percent < 100; percent++) {
    const c = mix(from, to, percent / 100)
    if (ok(c)) return c
  }
  return to
}

/**
 * The same hue at another luminance, for the dark theme. It's no more
 * saturated than `most`, and a near-white has as little colour as it shows.
 */
function shade(color: string, target: number, most = 0.6) {
  const rgb = channels(color)
  const [low, high] = [Math.min(...rgb), Math.max(...rgb)]
  const range = high - low
  const hue = rgb.map((v) => (range ? (v - low) / range : 0.5))
  const saturation = range && Math.min(range / (1 - Math.abs(high + low - 1)), range * 5, most)
  const at = (lightness: number) => {
    const spread = (1 - Math.abs(2 * lightness - 1)) * saturation
    return toHex(hue.map((v) => lightness + spread * (v - 0.5)))
  }
  let [from, to] = [0, 1]
  for (let i = 0; i < 16; i++) {
    const middle = (from + to) / 2
    if (luminance(at(middle)) < target) from = middle
    else to = middle
  }
  return at(to)
}

/* ---- the table's colours ---------------------------------------------------- */

export interface TableColors {
  band: string
  /** Its words, outlines and focus rings: white or ink. */
  onBand: string
  /** A placeholder on it, and a field's edge. */
  bandMuted: string
  /** Under a button on it that's pointed at. */
  bandHover: string
  /** What went wrong, or removes something. */
  bandDanger: string
  /** Words on a fill of `onBand` or `bandDanger`. */
  bandReversed: string
  /** The band is about as pale as the page: a line above and below it holds its edge. */
  bandRuled: boolean
  song: string
  line: string
}

type Theme = 'light' | 'dark'

const WHITE = '#ffffff'
/** The page a table is drawn on, and what's written on its rows (tokens.css). Print is light. */
const PAGE: Record<Theme, { page: string; ink: string; muted: string; edge: string }> = {
  light: { page: WHITE, ink: '#111111', muted: '#555555', edge: '#767676' },
  dark: { page: '#121212', ink: '#f2f2f2', muted: '#a8a8a8', edge: '#8a8a8a' },
}

type Band = Omit<TableColors, 'song' | 'line' | 'bandRuled'>

/** The usual colours as drawn. The band is the cloth, in both themes (--brand-*, tokens.css). */
const USUAL: Record<Theme, { band: Band; song: string; line: string }> = {
  light: {
    band: {
      band: USUAL_COLORS.band,
      onBand: WHITE,
      bandMuted: '#c4d6cc',
      bandHover: '#2b5e49',
      bandDanger: '#ffcbc5',
      bandReversed: '#111111',
    },
    song: USUAL_COLORS.song,
    line: USUAL_COLORS.line,
  },
  dark: {
    band: {
      band: '#173d2e',
      onBand: WHITE,
      bandMuted: '#b9cfc2',
      bandHover: '#245140',
      bandDanger: '#ffcbc5',
      bandReversed: '#121212',
    },
    song: '#1b2d24',
    line: '#454545',
  },
}

const AA = 4.5

/** A band's words are white or ink, whichever stands out more, and the rest follows them. */
function onBand(fill: string, ink: string): Band {
  const white = contrast(WHITE, fill) >= contrast(ink, fill)
  const words = white ? WHITE : ink
  const away = white ? '#000000' : WHITE
  // A few mid greys give neither 4.5:1: a shade further from the words does.
  const band = toward(fill, away, (c) => contrast(words, c) >= AA)
  // Hover steps toward the words, or away from them when that would blur them.
  const near = mix(band, words, 0.08)
  const bandHover = contrast(words, near) >= AA ? near : mix(band, away, 0.14)
  const reads = (c: string) => contrast(c, band) >= AA && contrast(c, bandHover) >= AA
  return {
    band,
    onBand: words,
    bandMuted: toward(mix(words, band, 0.25), words, reads),
    bandHover,
    bandDanger: toward(white ? '#ffcbc5' : '#a11d13', words, reads),
    bandReversed: white ? ink : WHITE,
  }
}

/** Words read on a song's row of this colour. */
const readable = (song: string, { ink, muted, edge }: (typeof PAGE)[Theme]) =>
  contrast(ink, song) >= 7 && contrast(muted, song) >= AA && contrast(edge, song) >= 3

const light = {
  band: (c: string) => onBand(c, PAGE.light.ink),
  /** Too strong for words, it's mixed with white until they read. */
  song: (c: string) => toward(c, WHITE, (s) => readable(s, PAGE.light)),
  line: (c: string) => c,
}

// The dark theme's shades keep the hue. Their luminance passes through the
// usual colours' own, and stays low enough for the page's light words.
const dark = {
  /** About as dark as the usual band; a paler choice gives a paler one. */
  band: (c: string) => onBand(shade(c, 0.036 + 0.05 * luminance(c)), PAGE.dark.page),
  /** As strong as the usual tint, fading to the page as the choice fades to white. */
  song: (c: string) => {
    const page = luminance(PAGE.dark.page)
    const strength = Math.min(1, (1 - Math.min(...channels(c))) / (1 - Math.min(...channels(USUAL_COLORS.song))))
    return shade(c, page + (luminance(USUAL.dark.song) - page) * strength, 0.36)
  },
  /** As far from the dark page as the line chosen is from a white one. */
  line: (c: string) => {
    const step = Math.min(contrast(c, WHITE), contrast(PAGE.dark.ink, PAGE.dark.page))
    return shade(c, step * (luminance(PAGE.dark.page) + 0.05) - 0.05)
  },
}

/** Paler than this against the page, a band could pass for it, or for a song's row. */
const PALE = 1.5

/** The table's colours in a theme. Print is always light. */
export function tableColors(colors: RunsheetColors, theme: Theme = 'light'): TableColors {
  const usual = USUAL[theme]
  const drawn = theme === 'light' ? light : dark
  const band = colors.band === USUAL_COLORS.band ? usual.band : drawn.band(colors.band)
  return {
    ...band,
    bandRuled: contrast(band.band, PAGE[theme].page) < PALE,
    song: colors.song === USUAL_COLORS.song ? usual.song : drawn.song(colors.song),
    line: colors.line === USUAL_COLORS.line ? usual.line : drawn.line(colors.line),
  }
}

/** The song colour is too strong for words, so the sheet and the PDF use a paler one. */
export const songIsPaler = (colors: RunsheetColors) => tableColors(colors).song !== colors.song

/** The same colours as custom properties, for the runsheet's root (runsheet.css). */
export function tableVars(t: TableColors, theme: Theme): Record<`--${string}`, string> {
  return {
    '--rs-band': t.band,
    '--rs-on-band': t.onBand,
    '--rs-band-muted': t.bandMuted,
    '--rs-band-hover': t.bandHover,
    '--rs-band-danger': t.bandDanger,
    '--rs-band-reversed': t.bandReversed,
    '--rs-band-edge': t.bandRuled ? t.line : 'transparent',
    '--song-row': t.song,
    // A song's buttons lift to the page, or to its grey when the row is as white as the page.
    '--song-hover': contrast(t.song, PAGE[theme].page) < 1.1 ? 'var(--surface-2)' : 'var(--bg)',
    '--table-line': t.line,
  }
}
