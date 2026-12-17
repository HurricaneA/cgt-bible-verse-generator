import { useRef } from 'react'
import type { ReactNode } from 'react'

export interface TabDef<T extends string> {
  value: T
  label: string
  /**
   * Shown instead of `label` on narrow screens. Must be a word from the label
   * (WCAG 2.5.3): the full label stays the accessible name.
   */
  shortLabel?: string
  icon?: ReactNode
}

interface Props<T extends string> {
  label: string
  /** null when the page shown isn't one of the tabs (the home screen). */
  value: T | null
  onChange: (v: T) => void
  tabs: TabDef<T>[]
  /** Owned by the parent so <TabPanel> can point back at the right tab. */
  id: string
}

/** ARIA tablist with manual activation and roving tabindex. */
export function TabList<T extends string>({ label, value, onChange, tabs, id }: Props<T>) {
  const refs = useRef(new Map<T, HTMLButtonElement>())
  // With nothing selected, the first tab is the one Tab lands on.
  const tabbable = tabs.some((t) => t.value === value) ? value : tabs[0]?.value

  function onKeyDown(e: React.KeyboardEvent) {
    // From the focused tab, which isn't the selected one when nothing is.
    const i = tabs.findIndex((t) => refs.current.get(t.value) === e.target)
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next < 0) return
    e.preventDefault()
    const t = tabs[next]
    onChange(t.value)
    refs.current.get(t.value)?.focus()
  }

  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((t) => {
        const selected = t.value === value
        return (
          <button
            key={t.value}
            ref={(el) => {
              if (el) refs.current.set(t.value, el)
              else refs.current.delete(t.value)
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${t.value}`}
            className="tab"
            aria-selected={selected}
            aria-controls={`${id}-panel-${t.value}`}
            tabIndex={t.value === tabbable ? 0 : -1}
            onClick={() => onChange(t.value)}
          >
            {t.icon}
            {t.shortLabel ? (
              <>
                <span className="tab__label">{t.label}</span>
                <span className="tab__short" aria-hidden="true">
                  {t.shortLabel}
                </span>
              </>
            ) : (
              t.label
            )}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({
  id,
  value,
  children,
}: {
  id: string
  value: string
  children: ReactNode
}) {
  return (
    <div role="tabpanel" id={`${id}-panel-${value}`} aria-labelledby={`${id}-tab-${value}`}>
      {children}
    </div>
  )
}
