import type { KeyboardEvent, PointerEvent, Ref } from 'react'
import { IconGripVertical } from '@tabler/icons-react'
import { isMac } from '../../ui/platform'

interface Props {
  name: string
  ref: Ref<HTMLElement>
  onPointerDown: (e: PointerEvent<HTMLElement>) => void
  onPointerMove: (e: PointerEvent<HTMLElement>) => void
  onPointerUp: (e: PointerEvent<HTMLElement>) => void
  onPointerCancel: (e: PointerEvent<HTMLElement>) => void
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
}

const alt = isMac ? '⌥' : 'Alt+'

/**
 * Drag handle. Out of the Tab order: from the keyboard a row moves with
 * ⌥/Alt+↑/↓ from any field in it, or "Move up/down" in its menu, so a stop
 * here on every row would only slow Tab down. Still a button, so a screen
 * reader finds it, and ↑/↓ reorder once it has focus.
 */
export default function Handle({ name, ref, ...rest }: Props) {
  return (
    <button
      ref={ref as Ref<HTMLButtonElement>}
      type="button"
      className="handle"
      tabIndex={-1}
      aria-label={`Reorder ${name}`}
      title={`Drag to reorder, or press ${alt}↑ or ${alt}↓ while editing it`}
      {...rest}
    >
      <IconGripVertical size={16} aria-hidden="true" />
    </button>
  )
}
