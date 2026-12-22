import { useEffect, useReducer, useRef, type ActionDispatch, type RefObject } from 'react'

/*
 * The one working document of a tool, kept in localStorage: read on load,
 * written a moment after each change, and flushed when the page is hidden, so
 * a phone that kills the tab doesn't lose the last edit.
 *
 * Stored as { v: version, [field]: doc }; anything else (another version, a
 * shape `isValid` rejects, storage blocked) reads as no document.
 */

export function readStored(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null // unavailable or malformed storage
  }
}

export function writeStored(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked — the session still works, it just won't persist */
  }
}

/** One document under one localStorage key, as { v: version, [field]: doc }. */
export interface StoredDocKey<T> {
  /** localStorage key, e.g. 'tamil-bible-md-checklist'. */
  key: string
  /** Stored as `v`; a different one reads as nothing stored. */
  version: number
  /** The stored object's field holding the document: 'checklist'. Default 'doc'. */
  field?: string
  isValid: (x: unknown) => x is T
}

/**
 * Storage of the caller's own, for a tool that keeps more than one document
 * (the runsheet keeps a draft per service): read once on load, then written
 * a moment after each change and when the page is hidden.
 */
export interface StoredDocStorage<T> {
  load: () => T | null
  save: (doc: T | null) => void
}

export type StoredDocOptions<T, A> = {
  reducer: (state: T | null, action: A) => T | null
} & (StoredDocKey<T> | { storage: StoredDocStorage<T> })

/** The stored document, if there is a valid one. */
export function loadStored<T>(
  key: string,
  version: number,
  isValid: (x: unknown) => x is T,
  field = 'doc',
): T | null {
  const stored = readStored(key) as Record<string, unknown> | null
  if (stored?.v === version && isValid(stored[field])) return stored[field]
  return null
}

/**
 * A reducer-held document that persists itself, under a key or in storage of
 * the caller's own. Returns the document, its dispatch, and a ref that always
 * holds the latest document (for handlers that outlive a render).
 */
export function useStoredDoc<T, A>(
  options: StoredDocOptions<T, A>,
): [T | null, ActionDispatch<[action: A]>, RefObject<T | null>] {
  // Fixed for the life of the page: read once, so the callbacks below stay put.
  const storage = useRef<StoredDocStorage<T> | null>(null)
  if (!storage.current) {
    if ('storage' in options) storage.current = options.storage
    else {
      const { key, version, field = 'doc', isValid } = options
      storage.current = {
        load: () => loadStored(key, version, isValid, field),
        save: (doc) => writeStored(key, { v: version, [field]: doc }),
      }
    }
  }
  const [doc, dispatch] = useReducer(options.reducer, null, () => storage.current!.load())

  const latest = useRef(doc)
  latest.current = doc

  useEffect(() => {
    const t = setTimeout(() => storage.current!.save(doc), 300)
    return () => clearTimeout(t)
  }, [doc])

  useEffect(() => {
    const flush = () => storage.current!.save(latest.current)
    const onVisibility = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return [doc, dispatch, latest]
}
