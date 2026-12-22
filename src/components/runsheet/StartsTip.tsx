import { useEffect, useRef, useState } from 'react'

const HELP =
  'Rows above this one count back from the service time; rows below follow on. To start the service at another row, choose “Service starts here” in its ⋯ menu, or select it (Esc) and press S.'

/**
 * "Service starts": the words on the service line, and a toggletip that says
 * how the times count from it and how to move it. The help is put in a live
 * region when it opens, so a screen reader hears it.
 */
export default function StartsTip({ className, label = 'Service starts' }: { className: string; label?: string }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  return (
    <span className="rs__starts" ref={root}>
      <button
        type="button"
        className={className}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.preventDefault()
            e.stopPropagation()
            setOpen(false)
          }
        }}
        onBlur={(e) => {
          if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false)
        }}
      >
        {label}
      </button>
      <span role="status" className="rs__tipwrap">
        {open && <span className="rs__tip">{HELP}</span>}
      </span>
    </span>
  )
}
