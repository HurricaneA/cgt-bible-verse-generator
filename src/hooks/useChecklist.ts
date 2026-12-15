import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import {
  checklistReducer,
  isChecklist,
  DEFAULT_TEMPLATE,
  type Checklist,
  type SkeletonTemplate,
} from '../lib/checklist'

const CHECKLIST_KEY = 'tamil-bible-md-checklist'
const TEMPLATE_KEY = 'tamil-bible-md-template'
const VERSION = 1

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null // unavailable or malformed storage
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked — the session still works, it just won't persist */
  }
}

function loadChecklist(): Checklist | null {
  const stored = read(CHECKLIST_KEY) as { v?: number; checklist?: unknown } | null
  if (stored?.v === VERSION && isChecklist(stored.checklist)) return stored.checklist
  return null
}

function loadTemplate(): SkeletonTemplate {
  const stored = read(TEMPLATE_KEY) as { v?: number; template?: Partial<SkeletonTemplate> } | null
  if (stored?.v === VERSION && stored.template) return { ...DEFAULT_TEMPLATE, ...stored.template }
  return DEFAULT_TEMPLATE
}

/**
 * The one working checklist, plus the skeleton template that builds next
 * week's. Writes are debounced while typing and flushed when the page is
 * hidden, so a phone that kills the tab doesn't lose the last edit.
 */
export function useChecklist() {
  const [checklist, dispatch] = useReducer(checklistReducer, null, loadChecklist)
  const [template, setTemplate] = useState<SkeletonTemplate>(loadTemplate)

  const latest = useRef(checklist)
  latest.current = checklist

  useEffect(() => {
    const t = setTimeout(() => write(CHECKLIST_KEY, { v: VERSION, checklist }), 300)
    return () => clearTimeout(t)
  }, [checklist])

  useEffect(() => {
    const flush = () => write(CHECKLIST_KEY, { v: VERSION, checklist: latest.current })
    const onVisibility = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const saveTemplate = useCallback((next: SkeletonTemplate) => {
    setTemplate(next)
    write(TEMPLATE_KEY, { v: VERSION, template: next })
  }, [])

  // The church name lives on the checklist but is remembered for next week.
  const setChurch = useCallback(
    (church: string) => {
      dispatch({ type: 'meta', patch: { church } })
      setTemplate((t) => {
        const next = { ...t, church }
        write(TEMPLATE_KEY, { v: VERSION, template: next })
        return next
      })
    },
    [],
  )

  return { checklist, dispatch, template, saveTemplate, setChurch }
}
