import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { useColorScheme } from '../../theme/ColorScheme'
import { useDismissToast, useToast } from '../../ui/Toast'
import {
  COLORS_KEY,
  USUAL_COLORS,
  loadColors,
  saveColors,
  tableColors,
  tableVars,
  type RunsheetColors,
} from '../../lib/runsheet-colors'

interface SheetColors {
  colors: RunsheetColors
  change: (part: keyof RunsheetColors, hex: string) => void
  /** Back to the usual colours, with a toast that offers Undo. */
  reset: () => void
}

const ColorsContext = createContext<SheetColors | null>(null)

/**
 * The runsheet's colours, held above the page rather than in it: dragging in
 * a colour picker changes them many times a second, and only what reads them
 * (SheetRoot, the tray, the export) is drawn again, never the rows.
 */
export function SheetColorsProvider({ children }: { children: ReactNode }) {
  const [colors, setColors] = useState(loadColors)
  const toast = useToast()
  const dismissToast = useDismissToast()
  const undoToast = useRef<number | null>(null)

  // Changed in another tab: one setting for every runsheet in this browser.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === COLORS_KEY || e.key === null) setColors(loadColors())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function set(next: RunsheetColors) {
    // An older Undo would now take back more than it says.
    if (undoToast.current !== null) dismissToast(undoToast.current)
    undoToast.current = null
    setColors(next)
    saveColors(next)
  }

  function reset() {
    const before = colors
    set(USUAL_COLORS)
    undoToast.current = toast('info', 'The runsheet is back to the usual colours.', {
      action: {
        label: 'Undo',
        onClick: () => {
          set(before)
          // The button goes with the toast: focus comes back to the tray, or what opens it.
          requestAnimationFrame(() => {
            const el = document.querySelector('.rs__colorreset') ?? document.querySelector('.rs__colorsbtn')
            if (el instanceof HTMLElement) el.focus()
          })
        },
      },
    })
  }

  return (
    <ColorsContext.Provider
      // Typed in capitals, it's still the same colour as the swatch.
      value={{ colors, change: (part, hex) => set({ ...colors, [part]: hex.toLowerCase() }), reset }}
    >
      {children}
    </ColorsContext.Provider>
  )
}

export function useSheetColors(): SheetColors {
  const c = useContext(ColorsContext)
  if (!c) throw new Error('useSheetColors outside <SheetColorsProvider>')
  return c
}

/** The runsheet's root element, which carries its colours for the theme in use. */
export function SheetRoot({ style, ...rest }: ComponentProps<'div'>) {
  const { colors } = useSheetColors()
  const { resolved } = useColorScheme()
  return <div {...rest} style={{ ...style, ...tableVars(tableColors(colors, resolved), resolved) } as CSSProperties} />
}
