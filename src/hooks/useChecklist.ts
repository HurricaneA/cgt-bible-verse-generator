import { useCallback, useState } from 'react'
import {
  checklistReducer,
  isChecklist,
  DEFAULT_TEMPLATE,
  type Checklist,
  type SkeletonTemplate,
} from '../lib/checklist'
import { loadStored, readStored, useStoredDoc, writeStored } from './useStoredDoc'

const CHECKLIST_KEY = 'tamil-bible-md-checklist'
const TEMPLATE_KEY = 'tamil-bible-md-template'
const VERSION = 1

/** The working checklist as this browser keeps it, e.g. for a runsheet to take this week's songs from. */
export function loadChecklist(): Checklist | null {
  return loadStored(CHECKLIST_KEY, VERSION, isChecklist, 'checklist')
}

function loadTemplate(): SkeletonTemplate {
  const stored = readStored(TEMPLATE_KEY) as { v?: number; template?: Partial<SkeletonTemplate> } | null
  if (stored?.v === VERSION && stored.template) return { ...DEFAULT_TEMPLATE, ...stored.template }
  return DEFAULT_TEMPLATE
}

/**
 * The one working checklist, plus the skeleton template that builds next
 * week's. Writes are debounced while typing and flushed when the page is
 * hidden, so a phone that kills the tab doesn't lose the last edit.
 */
export function useChecklist() {
  const [checklist, dispatch] = useStoredDoc({
    key: CHECKLIST_KEY,
    version: VERSION,
    field: 'checklist',
    reducer: checklistReducer,
    isValid: isChecklist,
  })
  const [template, setTemplate] = useState<SkeletonTemplate>(loadTemplate)

  const saveTemplate = useCallback((next: SkeletonTemplate) => {
    setTemplate(next)
    writeStored(TEMPLATE_KEY, { v: VERSION, template: next })
  }, [])

  // The church name lives on the checklist but is remembered for next week.
  const setChurch = useCallback(
    (church: string) => {
      dispatch({ type: 'meta', patch: { church } })
      setTemplate((t) => {
        const next = { ...t, church }
        writeStored(TEMPLATE_KEY, { v: VERSION, template: next })
        return next
      })
    },
    [dispatch],
  )

  return { checklist, dispatch, template, saveTemplate, setChurch }
}
