import { createContext, useContext } from 'react'
import type { RowPlace, RunItem, Runsheet, RunsheetAction } from '../../lib/runsheet'
import type { SheetTimes } from '../../lib/runsheet-time'

/** Which field of a row: what Enter moves to, and what focus comes back to after a move. */
export type RowField = 'row' | 'time' | 'len' | 'title' | 'key' | 'notes' | `cell:${string}`

/** What every section and row on the sheet works with, from the page. */
export interface Sheet {
  rs: Runsheet
  times: SheetTimes
  /** The row that starts the service, after the anchor's fallback. */
  anchorId: string | null
  /** How far each row's start moved in the last edit, for its "+2 min". */
  deltas: Map<string, number>
  /** Counts edits that moved rows, so each mark animates afresh. */
  deltaNonce: number
  /** Team cells under the detail rather than in columns. */
  stacked: boolean
  /** An edit; the same group within a moment is one step of Undo. */
  edit: (a: RunsheetAction | RunsheetAction[], group?: string) => void
  setLength: (row: RunItem, minutes: number, via: 'step' | 'typed') => void
  setTimeAt: (row: RunItem, minutes: number) => void
  setAnchor: (row: RunItem) => void
  /** A row, or a section with its rows, with Undo. */
  remove: (id: string) => void
  /** One place up or down the whole sheet, across a section's edge. */
  moveRow: (id: string, by: -1 | 1) => void
  /** A section and its rows past the section before or after it. */
  moveSection: (id: string, by: -1 | 1) => void
  /** A new row, which takes focus. Returns its id. */
  addRow: (at: RowPlace, fields?: Partial<RunItem>) => string
  /**
   * A new section, whose name takes focus; at the end of the sheet when no
   * place is given. Put above a row, it takes that row and the ones after it;
   * otherwise it comes with one empty row.
   */
  addSection: (at?: RowPlace) => void
  /** A field of a row, once it's on the page. */
  focus: (rowId: string, field: RowField) => void
  /** Out of a section from the keyboard: the next section's name, else "Add a section". */
  leaveSection: (sectionId: string | null) => void
}

export const SheetContext = createContext<Sheet | null>(null)

export function useSheet(): Sheet {
  const s = useContext(SheetContext)
  if (!s) throw new Error('useSheet outside the runsheet')
  return s
}
