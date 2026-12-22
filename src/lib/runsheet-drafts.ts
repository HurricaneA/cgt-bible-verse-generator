/*
 * Runsheets kept in this browser: one draft per runsheet, keyed by its id, so
 * Duplicate, New or a changed service time never writes over another
 * service's work. The 12 most recently updated are kept.
 *
 *   tamil-bible-runsheet           { v: 1, currentId }   the one open now
 *   tamil-bible-runsheet-drafts    { v: 1, drafts: { [id]: { runsheet, updated } } }
 *   tamil-bible-runsheet-template  { v: 1, template }    columns, church, service times
 *
 * Pure functions over a Storage-like store (localStorage by default). Storage
 * that's missing, full, blocked or malformed never throws: reads come back
 * empty and writes report false, and the session carries on unsaved.
 */

import { DEFAULT_TEMPLATE, MAX_COLUMNS, isRunsheet, type Runsheet, type RunsheetTemplate } from './runsheet'
import { wrap } from './runsheet-time'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const CURRENT_KEY = 'tamil-bible-runsheet'
export const DRAFTS_KEY = 'tamil-bible-runsheet-drafts'
export const TEMPLATE_KEY = 'tamil-bible-runsheet-template'
export const MAX_DRAFTS = 12
const VERSION = 1

/** What New and Open list as "On this device: 6 Dec · 6:00am, 7:30am". */
export interface DraftInfo {
  id: string
  date: string
  service: number
  title: string
  /** When it was last saved, in ms since the epoch. */
  updated: number
}

interface Draft {
  runsheet: Runsheet
  updated: number
}

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null // blocked, e.g. by privacy settings
  }
}

function read(store: StorageLike | null, key: string): unknown {
  try {
    const raw = store?.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null // unavailable or malformed storage
  }
}

function write(store: StorageLike | null, key: string, value: unknown): boolean {
  if (!store) return false
  try {
    store.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false // storage full or blocked
  }
}

/** Every stored draft that's still a runsheet, newest first. */
function readDrafts(store: StorageLike | null): [string, Draft][] {
  const stored = read(store, DRAFTS_KEY) as { v?: number; drafts?: unknown } | null
  if (stored?.v !== VERSION || !stored.drafts || typeof stored.drafts !== 'object') return []
  const out: [string, Draft][] = []
  for (const [id, x] of Object.entries(stored.drafts as Record<string, unknown>)) {
    const d = x as Partial<Draft> | null
    if (d && typeof d.updated === 'number' && isRunsheet(d.runsheet) && d.runsheet.id === id) {
      out.push([id, { runsheet: d.runsheet, updated: d.updated }])
    }
  }
  return out.sort((a, b) => b[1].updated - a[1].updated)
}

/** Writes the newest MAX_DRAFTS; when storage is full, drops the oldest until it fits. */
function writeDrafts(store: StorageLike | null, drafts: [string, Draft][]): boolean {
  let kept = drafts.slice(0, MAX_DRAFTS)
  for (;;) {
    if (write(store, DRAFTS_KEY, { v: VERSION, drafts: Object.fromEntries(kept) })) return true
    if (kept.length <= 1) return false
    kept = kept.slice(0, -1)
  }
}

/** The id of the runsheet open now, or null. */
export function currentId(store = browserStorage()): string | null {
  const stored = read(store, CURRENT_KEY) as { v?: number; currentId?: unknown } | null
  return stored?.v === VERSION && typeof stored.currentId === 'string' ? stored.currentId : null
}

/** Which runsheet is open now; null for none. */
export function setCurrent(id: string | null, store = browserStorage()): boolean {
  return write(store, CURRENT_KEY, { v: VERSION, currentId: id })
}

/** The runsheet open last time, if its draft is still here. */
export function loadCurrent(store = browserStorage()): Runsheet | null {
  const id = currentId(store)
  return id ? loadDraft(id, store) : null
}

/**
 * Saves this runsheet's draft as the newest (only the 12 newest are kept) and
 * makes it the current one. False if storage refused it.
 */
export function saveDraft(rs: Runsheet, store = browserStorage()): boolean {
  const drafts = readDrafts(store).filter(([id]) => id !== rs.id)
  // Strictly newer than the rest, even within one millisecond.
  const updated = Math.max(Date.now(), (drafts[0]?.[1].updated ?? 0) + 1)
  const ok = writeDrafts(store, [[rs.id, { runsheet: rs, updated }], ...drafts])
  setCurrent(rs.id, store)
  return ok
}

/** The drafts on this device, newest first. */
export function listDrafts(store = browserStorage()): DraftInfo[] {
  return readDrafts(store).map(([id, { runsheet, updated }]) => ({
    id,
    date: runsheet.date,
    service: runsheet.service,
    title: runsheet.title,
    updated,
  }))
}

export function loadDraft(id: string, store = browserStorage()): Runsheet | null {
  return readDrafts(store).find(([d]) => d === id)?.[1].runsheet ?? null
}

/** Forgets a draft. If it was the current one, none is current. */
export function removeDraft(id: string, store = browserStorage()): boolean {
  const drafts = readDrafts(store)
  if (!drafts.some(([d]) => d === id)) return true
  const ok = writeDrafts(store, drafts.filter(([d]) => d !== id))
  if (currentId(store) === id) setCurrent(null, store)
  return ok
}

/* ---- template ------------------------------------------------------------ */

const serviceList = (xs: number[]) =>
  [...new Set(xs.filter(Number.isFinite).map((m) => wrap(Math.round(m))))].sort((a, b) => a - b)

/** The remembered template, or the default; whatever's damaged falls back to the default. */
export function loadTemplate(store = browserStorage()): RunsheetTemplate {
  const stored = read(store, TEMPLATE_KEY) as { v?: number; template?: unknown } | null
  const t = (stored?.v === VERSION && stored.template && typeof stored.template === 'object'
    ? stored.template
    : {}) as Partial<Record<keyof RunsheetTemplate, unknown>>
  const columns =
    Array.isArray(t.columns) && t.columns.every((c) => typeof c === 'string')
      ? (t.columns as string[]).slice(0, MAX_COLUMNS)
      : [...DEFAULT_TEMPLATE.columns]
  return {
    columns,
    church: typeof t.church === 'string' ? t.church : DEFAULT_TEMPLATE.church,
    services: Array.isArray(t.services)
      ? serviceList(t.services.filter((m): m is number => typeof m === 'number'))
      : [...DEFAULT_TEMPLATE.services],
  }
}

export function saveTemplate(t: RunsheetTemplate, store = browserStorage()): boolean {
  return write(store, TEMPLATE_KEY, { v: VERSION, template: t })
}

/**
 * The template with this service time among the church's services, kept
 * sorted and unique. The same template back when it's already there.
 */
export function rememberService(t: RunsheetTemplate, minutes: number): RunsheetTemplate {
  if (!Number.isFinite(minutes)) return t
  const m = wrap(Math.round(minutes))
  return t.services.includes(m) ? t : { ...t, services: serviceList([...t.services, m]) }
}
