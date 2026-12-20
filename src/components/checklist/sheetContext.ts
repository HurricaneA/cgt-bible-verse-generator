import { createContext, useContext } from 'react'

/** The section the MD is on, in the song card or in the sheet's Markdown. */
export interface ActiveSection {
  songId: string
  sectionId: string
  /** Where the MD is working: the other side follows. */
  from: 'card' | 'md'
  /** Counts each move, so the same section can be brought into view again. */
  nonce: number
}

/** Lets any song card show its chord sheet in the preview pane, and keeps the two in step. */
export interface SheetLink {
  open: (songId: string) => void
  /** Wide screens show the preview pane beside the form. */
  wide: boolean
  active: ActiveSection | null
  setActive: (songId: string, sectionId: string, from: ActiveSection['from']) => void
  /** Work moved on to something that isn't a section (a part, the song's name): nothing is marked. */
  clear: () => void
}

export const SheetContext = createContext<SheetLink>({
  open: () => {},
  wide: false,
  active: null,
  setActive: () => {},
  clear: () => {},
})

export const useSheetLink = () => useContext(SheetContext)
