import { useEffect, useId, useRef, useState } from 'react'
import { IconPlus, IconX } from '@tabler/icons-react'
import { Button, IconButton } from '../../ui/Button'

export interface TrayGroup<T extends string> {
  title?: string
  options: { value: T; label: string }[]
}

interface Props<T extends string> {
  /** Trigger text, e.g. "Add part". */
  label: string
  groups: TrayGroup<T>[]
  onPick: (value: T) => void
}

/**
 * "+ Add …" that opens inline into a tray of choices. Inline rather than a
 * popover: on a phone it can't be clipped or covered, and it pushes the page
 * down exactly where the new block will appear.
 */
export default function AddTray<T extends string>({ label, groups, onPick }: Props<T>) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const trayRef = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)
  const id = useId()

  useEffect(() => {
    if (open) trayRef.current?.querySelector<HTMLButtonElement>('.tray__chip')?.focus()
    else if (restoreFocus.current) {
      restoreFocus.current = false
      triggerRef.current?.focus()
    }
  }, [open])

  if (!open) {
    return (
      <Button
        ref={triggerRef}
        size="sm"
        variant="ghost"
        className="addbtn"
        leftSection={<IconPlus size={16} aria-hidden="true" />}
        aria-expanded={false}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
    )
  }

  return (
    <div
      ref={trayRef}
      className="tray"
      role="group"
      aria-labelledby={id}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          restoreFocus.current = true
          setOpen(false)
        }
      }}
    >
      <div className="tray__head">
        <span className="tray__title" id={id}>
          {label}
        </span>
        <IconButton
          label="Close"
          onClick={() => {
            restoreFocus.current = true
            setOpen(false)
          }}
        >
          <IconX size={16} />
        </IconButton>
      </div>
      {groups.map((g, gi) => (
        <div className="tray__group" key={g.title ?? gi}>
          {g.title && <span className="tray__group-title">{g.title}</span>}
          <div className="tray__chips">
            {g.options.map((o) => (
              <button
                key={o.value}
                type="button"
                className="tray__chip"
                onClick={() => {
                  setOpen(false)
                  onPick(o.value)
                }}
              >
                <IconPlus size={14} aria-hidden="true" />
                {o.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
