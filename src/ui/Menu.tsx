import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconCheck, IconDots } from '@tabler/icons-react'

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  disabled?: boolean
  danger?: boolean
  /**
   * A choice of one (menuitemradio): true on the current one, which shows a
   * check in place of its icon. Leave it out for a plain action.
   */
  checked?: boolean
}

export type MenuEntry = MenuItem | 'separator'

interface Props {
  /** Accessible name of the trigger, e.g. "Options for Chorus". */
  label: string
  items: MenuEntry[]
  /** Extra class for the trigger, e.g. to sit on a coloured surface. */
  triggerClassName?: string
}

/**
 * ARIA menu button. Focus moves into the menu on open and back to the trigger
 * on close; arrows, Home/End and Escape behave as the pattern specifies. The
 * list is absolutely positioned (ancestors keep overflow visible) and flips
 * above the trigger when there's no room below.
 */
export function Menu({ label, items, triggerClassName }: Props) {
  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()

  const enabled = () =>
    Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled), [role="menuitemradio"]:not(:disabled)',
      ) ??
        [],
    )

  function close(returnFocus = true) {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }

  // Measure once the list exists, before paint, so it never flashes in the
  // wrong place.
  useLayoutEffect(() => {
    if (!open || !listRef.current || !triggerRef.current) return
    const trigger = triggerRef.current.getBoundingClientRect()
    const h = listRef.current.offsetHeight
    const below = window.innerHeight - trigger.bottom
    setPlacement(below < h + 12 && trigger.top > below ? 'top' : 'bottom')
    enabled()[0]?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) close(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function onListKeyDown(e: React.KeyboardEvent) {
    const list = enabled()
    const i = list.indexOf(document.activeElement as HTMLButtonElement)
    let next = -1
    if (e.key === 'ArrowDown') next = (i + 1) % list.length
    else if (e.key === 'ArrowUp') next = (i - 1 + list.length) % list.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = list.length - 1
    else if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    } else if (e.key === 'Tab') {
      close(false)
      return
    }
    if (next < 0) return
    e.preventDefault()
    list[next]?.focus()
  }

  return (
    <div className="menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={['btn', 'btn--icon', triggerClassName].filter(Boolean).join(' ')}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        <IconDots size={18} />
      </button>

      {open && (
        <div
          ref={listRef}
          id={id}
          className="menu__list"
          role="menu"
          aria-label={label}
          data-placement={placement}
          onKeyDown={onListKeyDown}
        >
          {items.map((item, i) =>
            item === 'separator' ? (
              <div key={`sep-${i}`} className="menu__sep" role="separator" />
            ) : (
              <button
                key={item.label}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.checked}
                tabIndex={-1}
                className="menu__item"
                data-danger={item.danger || undefined}
                disabled={item.disabled}
                onClick={() => {
                  close()
                  item.onSelect()
                }}
              >
                <span className="menu__icon" aria-hidden="true">
                  {item.checked ? <IconCheck size={16} /> : item.icon}
                </span>
                {item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}
