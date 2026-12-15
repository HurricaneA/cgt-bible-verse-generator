import type { KeyboardEvent, PointerEvent, Ref } from 'react'
import { IconGripVertical } from '@tabler/icons-react'

interface Props {
  name: string
  ref: Ref<HTMLElement>
  onPointerDown: (e: PointerEvent<HTMLElement>) => void
  onPointerMove: (e: PointerEvent<HTMLElement>) => void
  onPointerUp: (e: PointerEvent<HTMLElement>) => void
  onPointerCancel: (e: PointerEvent<HTMLElement>) => void
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
}

/** Drag handle. Also a button, so ↑/↓ reorder from the keyboard. */
export default function Handle({ name, ref, ...rest }: Props) {
  return (
    <button
      ref={ref as Ref<HTMLButtonElement>}
      type="button"
      className="handle"
      aria-label={`Reorder ${name}`}
      title="Drag to reorder, or press the up and down arrow keys"
      {...rest}
    >
      <IconGripVertical size={16} aria-hidden="true" />
    </button>
  )
}
