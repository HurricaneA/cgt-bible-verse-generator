/*
 * The runsheet's clock: every start time, worked out from the lengths, the
 * service time and the anchor (the item row that starts the service). Times
 * are minutes after midnight and are never stored, so they can't disagree
 * with the lengths.
 *
 *   offset(row) = the lengths of the item rows above it
 *   start(row)  = service + offset(row) − offset(anchor)
 *
 * So a longer row below the anchor pushes every later row down, and a longer
 * row above it pulls that row and the ones above it earlier: the service
 * still starts on time. Section rows and rows with no length add nothing.
 *
 * Starts may fall before midnight (negative) or after it (1440 and over);
 * wrap() them for display. Also here: the time and length parsers and
 * formatters, in Fluro's style ("6:00am", "5 min").
 */

import type { Runsheet } from './runsheet'

export const DAY = 1440
/** The longest a row may be: ten hours. */
export const MAX_MINUTES = 600

/** Minutes onto the 24-hour clock, 0–1439. */
export const wrap = (m: number) => ((m % DAY) + DAY) % DAY

/**
 * The shortest way round the clock from one time to another, −720 to 719:
 * how far a row moved, even when the sheet crossed midnight.
 */
export function deltaMinutes(from: number, to: number): number {
  const d = wrap(to - from)
  return d >= DAY / 2 ? d - DAY : d
}

/* ---- the engine ---------------------------------------------------------- */

export interface RowTime {
  /** Minutes after midnight, unwrapped. */
  start: number
  /** start + length for items; a section row's end is its start. */
  end: number
}

export interface SheetTimes {
  rows: Map<string, RowTime>
  /** The first item's start (the service time when there are no items). */
  first: number
  /** The last item's end. */
  last: number
  /** When the service starts: the anchor's start. */
  serviceStart: number
}

/** Every row's start and end. Section rows take the start of the next item. */
export function computeTimes(rs: Runsheet): SheetTimes {
  const offsets = new Map<string, number>()
  let sum = 0
  for (const row of rs.rows) {
    offsets.set(row.id, sum)
    if (row.kind === 'item') sum += row.minutes
  }
  // With no anchor, or one that's gone, the first item starts the service.
  const anchor =
    rs.rows.find((r) => r.kind === 'item' && r.id === rs.anchorId) ??
    rs.rows.find((r) => r.kind === 'item')
  const base = rs.service - (anchor ? (offsets.get(anchor.id) ?? 0) : 0)

  const rows = new Map<string, RowTime>()
  for (const row of rs.rows) {
    const start = base + (offsets.get(row.id) ?? 0)
    rows.set(row.id, { start, end: row.kind === 'item' ? start + row.minutes : start })
  }
  return { rows, first: base, last: base + sum, serviceStart: rs.service }
}

/**
 * A section's span: from its first item's start to its last item's end, for
 * headings like "5:45 – 5:55am · 10 min". A section with no items spans
 * nothing, at the time it falls. Null if there's no such section.
 */
export function sectionSpan(
  rs: Runsheet,
  sectionId: string,
  times: SheetTimes = computeTimes(rs),
): { start: number; end: number; minutes: number } | null {
  const i = rs.rows.findIndex((r) => r.id === sectionId && r.kind === 'section')
  if (i < 0) return null
  const start = times.rows.get(sectionId)?.start ?? rs.service
  let end = start
  for (let j = i + 1; j < rs.rows.length && rs.rows[j].kind !== 'section'; j++) {
    end = times.rows.get(rs.rows[j].id)?.end ?? end
  }
  return { start, end, minutes: end - start }
}

/* ---- times --------------------------------------------------------------- */

// 6 · 6:00 · 6.30 · 630 · 0630 · 18:30, then an optional am/pm (a.m., p…).
const TIME = /^(\d{1,2})(?:[:.]?(\d{2}))?\s*(?:([ap])\.?\s*(?:m\.?)?)?$/

/** How far apart two times are on the clock face, either way round. */
const apart = (a: number, b: number) => {
  const d = wrap(a - b)
  return Math.min(d, DAY - d)
}

/**
 * A typed time, in minutes after midnight, or null if it isn't one.
 *
 * - "6", "6:00", "6am", "6 am", "6.30pm", "6:30 PM", "6:30p", "630",
 *   "18:30", "0630", "12pm" (noon) and "12am" (midnight).
 * - 13–23, 0, and an hour written with a leading zero ("06:30", "0630") are
 *   read as 24-hour.
 * - Otherwise, with no am/pm, an hour of 1–12 is read as whichever of am or
 *   pm is nearer `near` (the row's current time), so "7:15" near 6:00am is
 *   7:15am. With no `near`, it's am, except 12, which is noon.
 */
export function parseTime(text: string, near?: number): number | null {
  const m = TIME.exec(text.trim().toLowerCase())
  if (!m) return null
  const h = Number(m[1])
  const min = m[2] ? Number(m[2]) : 0
  if (min > 59) return null

  if (m[3]) {
    if (h < 1 || h > 12) return null
    return ((h % 12) + (m[3] === 'p' ? 12 : 0)) * 60 + min
  }
  if (h > 23) return null
  if (h === 0 || h > 12 || m[1].startsWith('0')) return h * 60 + min

  const am = (h % 12) * 60 + min
  const pm = am + 12 * 60
  if (near === undefined || !Number.isFinite(near)) return h === 12 ? pm : am
  return apart(am, near) <= apart(pm, near) ? am : pm
}

/** "6:00am", "12:15pm": lowercase, no space (Fluro's style). Wraps first. */
export function formatTime(m: number): string {
  const t = wrap(Math.round(m))
  const h = Math.floor(t / 60)
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`
}

/**
 * "5:45 – 5:55am", dropping the first am/pm when both match; "11:45am –
 * 12:15pm" when they don't. Just the one time when the two are the same.
 */
export function formatRange(a: number, b: number): string {
  const x = formatTime(a)
  const y = formatTime(b)
  if (x === y && Math.round(a) === Math.round(b)) return x
  return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -2)} – ${y}` : `${x} – ${y}`
}

/* ---- lengths ------------------------------------------------------------- */

const MINS = '(?:m|mins?|minutes?)'
const HOURS = '(?:h|hrs?|hours?)'
const PLAIN = new RegExp(`^(\\d{1,3})\\s*${MINS}?$`)
const WITH_HOURS = new RegExp(`^(\\d{1,2})\\s*${HOURS}(?:\\s*(\\d{1,2})\\s*${MINS}?)?$`)
const CLOCK = /^(\d{1,2})[:.](\d{2})$/

/**
 * A typed length in minutes, or null if it isn't one. "5", "5m", "5 min",
 * "5 mins", "90", "90 min", "1h", "1h30", "1h 30", "1 h 15 min", and "1:30"
 * or "1.30" (an hour and a half). Empty is 0, a row with no length. Over 600
 * (ten hours) is refused rather than cut down.
 */
export function parseMinutes(text: string): number | null {
  const s = text.trim().toLowerCase()
  if (!s) return 0
  let v: number
  let m: RegExpExecArray | null
  if ((m = PLAIN.exec(s))) v = Number(m[1])
  else if ((m = WITH_HOURS.exec(s) ?? CLOCK.exec(s))) {
    const min = m[2] ? Number(m[2]) : 0
    if (min > 59) return null
    v = Number(m[1]) * 60 + min
  } else return null
  return v <= MAX_MINUTES ? v : null
}

/** "5 min", "1 h", "1 h 15 min". */
export function formatMinutes(m: number): string {
  const v = Math.max(0, Math.round(m))
  const h = Math.floor(v / 60)
  const r = v % 60
  if (!h) return `${r} min`
  return r ? `${h} h ${r} min` : `${h} h`
}
