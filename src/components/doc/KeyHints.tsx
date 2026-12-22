import { useState, type ReactNode } from 'react'

/*
 * A document page's keyboard shortcuts, folded under its file bar when asked
 * for (DocBar's Shortcuts). Each page lists its own keys; the panel, its
 * rows and whether it was left open are the same for all of them.
 */

/** A key, as printed in a hint. */
export const K = (props: { children: string }) => <kbd className="kbd">{props.children}</kbd>

export interface KeyRow {
  /** The row's label id, unique on the page. */
  id: string
  label: string
  items: ReactNode[]
}

export function KeyHints({ rows }: { rows: KeyRow[] }) {
  return (
    <div className="mdkeys">
      {rows.map((row) => (
        <div key={row.id} className="mdkeys__row">
          <span className="mdkeys__label" id={row.id}>
            {row.label}
          </span>
          <ul aria-labelledby={row.id}>
            {row.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** Whether the shortcuts were last left open on this page, remembered under `storageKey`. */
export function useKeysOpen(storageKey: string): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === '1'
    } catch {
      return false
    }
  })
  return [
    open,
    (next: boolean) => {
      setOpen(next)
      try {
        localStorage.setItem(storageKey, next ? '1' : '0')
      } catch {
        /* storage blocked: it just won't be remembered */
      }
    },
  ]
}
