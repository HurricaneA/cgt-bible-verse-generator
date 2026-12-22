import {
  anchorRow,
  isItem,
  runsheetReducer,
  type RunItem,
  type RunRow,
  type Runsheet,
  type RunsheetAction,
} from '../../lib/runsheet'
import { computeTimes, deltaMinutes, formatMinutes, formatTime, wrap, type SheetTimes } from '../../lib/runsheet-time'

/*
 * What the runsheet says about an edit: the toasts that carry each change
 * once (the per-row "+2 min" marks are for the eye only), and the names it
 * gives rows and dates.
 */

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A row as a toast or a label names it. */
export function rowName(row: RunRow): string {
  const t = row.title.trim()
  if (t) return t
  if (row.kind === 'section') return 'this section'
  return row.song ? 'this song' : 'this row'
}

/** "Rows" or "Rows" with a capital: the start of a sentence. */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "2 min later", "1 h 30 min earlier". */
export function moveWords(d: number): string {
  return `${formatMinutes(Math.abs(d))} ${d > 0 ? 'later' : 'earlier'}`
}

/** "6 Dec": a short date for lists. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d))
}

/** "Sunday 6 December", as the setup names a checklist's Sunday. */
export function dayMonth(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(y, m - 1, d))
    .replace(',', '')
}

/** The runsheet as an action leaves it, for a toast that says what happened. */
export const apply = (rs: Runsheet, actions: RunsheetAction[]) =>
  actions.reduce<Runsheet | null>(runsheetReducer, rs) ?? rs

/**
 * After a row's length changed: what moved and where the runsheet ends now.
 * "Amazing Grace is now 7 min. The 9 rows after it moved 2 min later; the
 * runsheet ends at 7:32am." Before the service start, rows count back, so it
 * says that instead.
 */
export function lengthMessage(before: Runsheet, after: Runsheet, id: string): string {
  const row = after.rows.find((r): r is RunItem => r.id === id && isItem(r))
  const old = before.rows.find((r): r is RunItem => r.id === id && isItem(r))
  if (!row || !old) return 'Length changed.'
  const name = rowName(row)
  const now = row.minutes ? `${cap(name)} is now ${formatMinutes(row.minutes)}.` : `${cap(name)} has no length now.`
  const d = row.minutes - old.minutes
  if (!d) return now
  const a = computeTimes(after)
  const items = after.rows.filter(isItem)
  const i = items.findIndex((r) => r.id === id)
  const anchor = anchorRow(after)
  const ai = anchor ? items.findIndex((r) => r.id === anchor.id) : 0
  if (i < ai) {
    // Before the service starts: it and the rows above it count back.
    const above = i
    const start = a.rows.get(id)?.start ?? 0
    const who = above ? `It and the ${plural(above, 'row')} above it start` : 'It starts'
    return `${now} ${who} ${moveWords(-d)}, at ${formatTime(start)}; the service still starts at ${formatTime(after.service)}.`
  }
  const after_ = items.length - i - 1
  const ends = `the runsheet ends at ${formatTime(a.last)}`
  if (!after_) return `${now} ${cap(ends)}.`
  const rows = after_ === 1 ? 'The row after it' : `The ${plural(after_, 'row')} after it`
  return `${now} ${rows} moved ${moveWords(d)}; ${ends}.`
}

/** After a time typed on a row (or the service time) moved the whole sheet. */
export function shiftMessage(before: Runsheet, after: Runsheet): string {
  const d = deltaMinutes(before.service, after.service)
  return `Every row moved ${moveWords(d)}. The service now starts ${formatTime(after.service)}.`
}

/** After the service start moved to another row. */
export function anchorMessage(after: Runsheet): string {
  const row = anchorRow(after)
  if (!row) return 'The service start moved.'
  return `The service now starts at ${rowName(row)}. Rows above it count back from ${formatTime(after.service)}.`
}

/** After rows were removed: what went, and where the runsheet ends now if that moved. */
export function removeMessage(before: Runsheet, after: Runsheet, removed: RunRow[]): string {
  const head = removed[0]
  const what =
    head.kind === 'section'
      ? removed.length > 1
        ? `Removed the ${rowName(head)} section and its ${plural(removed.length - 1, 'row')}.`
        : `Removed the ${rowName(head)} section.`
      : `Removed ${rowName(head)}.`
  const b = computeTimes(before)
  const a = computeTimes(after)
  return Math.round(a.last) !== Math.round(b.last) ? `${what} The runsheet ends at ${formatTime(a.last)}.` : what
}

/**
 * How far each row's start moved from one version of a runsheet to the next,
 * for the "+2 min" marks. Rows that are new, or a sheet that moved as a
 * whole (a typed time), mark nothing.
 */
export function movedRows(
  bt: SheetTimes,
  after: Runsheet,
  at: SheetTimes,
): { deltas: Map<string, number>; shift: number } {
  const deltas = new Map<string, number>()
  const seen = new Set<number>()
  let rows = 0
  for (const row of after.rows) {
    if (!isItem(row)) continue
    const was = bt.rows.get(row.id)
    const now = at.rows.get(row.id)
    if (!was || !now) continue
    rows++
    const d = deltaMinutes(wrap(was.start), wrap(now.start))
    seen.add(d)
    if (d) deltas.set(row.id, d)
  }
  // Every row by the same amount: the sheet shifted. One toast says it.
  if (seen.size === 1 && rows > 1 && deltas.size === rows) {
    return { deltas: new Map(), shift: [...seen][0] }
  }
  return { deltas, shift: 0 }
}

/** "+2 min", "−1 h 5 min". */
export const deltaLabel = (d: number) => `${d > 0 ? '+' : '−'}${formatMinutes(Math.abs(d))}`
