import { useCallback, useState } from 'react'
import { runsheetReducer, type Runsheet, type RunsheetAction, type RunsheetTemplate } from '../lib/runsheet'
import { loadCurrent, loadTemplate, saveDraft, saveTemplate as storeTemplate, setCurrent } from '../lib/runsheet-drafts'
import { useStoredDoc } from './useStoredDoc'

/*
 * The runsheet open now, with its Undo history, kept in this browser as one
 * draft per runsheet (runsheet-drafts.ts): New, a draft from the list, or
 * Duplicate switch to another runsheet without touching this one's draft.
 * Writes are debounced while typing and flushed when the page is hidden.
 */

/** How many edits ⌘Z can go back through. */
const DEPTH = 100
/** Typing in one field within this long is one step of Undo. */
const COALESCE_MS = 1500

export interface RunsheetHistory {
  doc: Runsheet | null
  past: Runsheet[]
  future: Runsheet[]
  /** The last edit's coalescing group, and when it happened. */
  group: string | null
  at: number
}

export type HistoryAction =
  /** One or more edits, as one step of Undo. `group` joins it to the step before. */
  | { type: 'do'; actions: RunsheetAction[]; group?: string; at: number }
  | { type: 'undo' }
  | { type: 'redo' }
  /** Another runsheet in the editor: a fresh history. */
  | { type: 'reset'; doc: Runsheet | null }

export function historyReducer(h: RunsheetHistory, a: HistoryAction): RunsheetHistory {
  switch (a.type) {
    case 'reset':
      return { doc: a.doc, past: [], future: [], group: null, at: 0 }
    case 'undo': {
      if (!h.past.length || !h.doc) return h
      const doc = h.past[h.past.length - 1]
      return { doc, past: h.past.slice(0, -1), future: [h.doc, ...h.future], group: null, at: 0 }
    }
    case 'redo': {
      if (!h.future.length || !h.doc) return h
      const [doc, ...future] = h.future
      return { doc, past: [...h.past, h.doc].slice(-DEPTH), future, group: null, at: 0 }
    }
    case 'do': {
      const doc = a.actions.reduce(runsheetReducer, h.doc)
      if (doc === h.doc || !doc || !h.doc) return h
      const joined = !!a.group && a.group === h.group && a.at - h.at < COALESCE_MS && h.past.length > 0
      return {
        doc,
        past: joined ? h.past : [...h.past, h.doc].slice(-DEPTH),
        future: [],
        group: a.group ?? null,
        at: a.at,
      }
    }
  }
}

const fresh = (doc: Runsheet | null): RunsheetHistory => ({ doc, past: [], future: [], group: null, at: 0 })

const storage = {
  load: () => fresh(loadCurrent()),
  save: (h: RunsheetHistory | null) => {
    if (h?.doc) saveDraft(h.doc)
    else setCurrent(null)
  },
}

const reducer = (h: RunsheetHistory | null, a: HistoryAction) => historyReducer(h ?? fresh(null), a)

export function useRunsheet() {
  const [history, send, latest] = useStoredDoc<RunsheetHistory, HistoryAction>({ reducer, storage })
  const h = history ?? fresh(null)
  const [template, setTemplate] = useState<RunsheetTemplate>(loadTemplate)

  /** An edit. Same `group` within a moment (typing in one field) is one step of Undo. */
  const dispatch = useCallback(
    (action: RunsheetAction | RunsheetAction[], group?: string) =>
      send({ type: 'do', actions: Array.isArray(action) ? action : [action], group, at: Date.now() }),
    [send],
  )

  /** Puts another runsheet in the editor, after this one's draft is written. */
  const open = useCallback(
    (doc: Runsheet | null) => {
      const now = latest.current?.doc
      if (now) saveDraft(now)
      send({ type: 'reset', doc })
    },
    [send, latest],
  )

  const undo = useCallback(() => send({ type: 'undo' }), [send])
  const redo = useCallback(() => send({ type: 'redo' }), [send])

  const saveTemplate = useCallback((next: RunsheetTemplate) => {
    setTemplate(next)
    storeTemplate(next)
  }, [])

  return {
    runsheet: h.doc,
    dispatch,
    open,
    undo,
    redo,
    /** The last edit's coalescing group: edits in one group read as one change. */
    group: h.group,
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
    template,
    saveTemplate,
    /** The runsheet in the editor now, for handlers that outlive a render. */
    latest: () => latest.current?.doc ?? null,
  }
}
