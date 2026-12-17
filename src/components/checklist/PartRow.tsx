import { useEffect, useRef } from 'react'
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react'
import { AutoTextarea, Segmented, ToggleChip } from '../../ui/controls'
import { Combobox } from '../../ui/Combobox'
import { Menu } from '../../ui/Menu'
import { composing } from '../../ui/fieldNav'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import Handle from './Handle'
import {
  PARTS,
  PART_ORDER,
  ENDINGS,
  retype,
  type EndingStyle,
  type Part,
  type PartType,
} from '../../lib/checklist'
import type { useSortable } from '../../ui/useSortable'

type Sortable = ReturnType<typeof useSortable>

// Song parts first, then cues and notes, as the catalogue orders them.
const TYPE_OPTIONS = PART_ORDER.map((t) => ({
  value: t,
  label: PARTS[t].label,
  keywords: PARTS[t].longLabel,
}))

const plainKey = (e: React.KeyboardEvent) => !(e.shiftKey || e.altKey || e.ctrlKey || e.metaKey)

interface Props {
  part: Part
  index: number
  count: number
  sortable: Sortable
  /** Replaces the catalogue placeholder, e.g. a key-aware transition hint. */
  placeholder?: string
  /** Where focus goes when the row first appears. */
  autoFocus?: 'type' | 'text'
  /**
   * Made by Enter and not touched yet. Its picker starts empty; with nothing
   * typed there, a second Enter takes it back out and goes on to the next
   * song (as Enter on an empty bullet ends a list), and Esc or Backspace take
   * it back out and return to where Enter was pressed.
   */
  fresh?: boolean
  onChange: (patch: Partial<Omit<Part, 'id'>>) => void
  onRemove: () => void
  /** Enter in the text. The song decides where that goes. */
  onEnter: (from: HTMLTextAreaElement, empty: boolean) => void
  onDiscard: (then: 'leave' | 'back') => void
  /** No longer fresh. */
  onSettle: () => void
}

/**
 * One block of a song: what it is (a picker you can type into) and what the
 * band needs to know about it.
 */
export default function PartRow({
  part,
  index,
  count,
  sortable,
  placeholder,
  autoFocus,
  fresh,
  onChange,
  onRemove,
  onEnter,
  onDiscard,
  onSettle,
}: Props) {
  const info = PARTS[part.type]
  const typeRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const { onKeyDown: moveKeys, ...item } = sortable.itemProps(part.id)

  useEffect(() => {
    if (autoFocus === 'text') textRef.current?.focus()
    else if (autoFocus === 'type') typeRef.current?.querySelector('input')?.focus()
  }, [autoFocus])

  return (
    <li
      className="part"
      data-remember={part.remember || undefined}
      aria-label={`${info.label} part`}
      data-block="part"
      tabIndex={-1}
      {...item}
      onKeyDown={(e) => {
        moveKeys(e)
        if (!isRemoveKey(e)) return
        // Selected: Delete removes the part (Undo in the toast).
        e.preventDefault()
        const next = afterRemoval(e.currentTarget)
        if (next) selectBlock(next)
        onRemove()
      }}
    >
      <Handle name={info.label} {...sortable.handleProps(part.id)} />
      <div className="part__type" ref={typeRef} onBlur={() => fresh && onSettle()}>
        <Combobox
          className="part__picker"
          label="Part"
          hideLabel
          searchable
          preferPrefix
          commitOnTab
          placeholder="Part…"
          value={fresh ? null : part.type}
          options={TYPE_OPTIONS}
          onChange={(type) => {
            onChange(retype(part, type as PartType))
            onSettle()
          }}
          // Chosen with Enter or a tap: on to the text. Tab moves on by itself.
          onCommit={(via) => via !== 'tab' && textRef.current?.focus()}
          onKeyDown={(e) => {
            if (composing(e) || !plainKey(e)) return
            const typed = e.currentTarget.value !== ''
            const listOpen = e.currentTarget.getAttribute('aria-expanded') === 'true'
            // While the list is open, its own keys apply.
            if (e.key === 'Enter' && !listOpen) {
              e.preventDefault()
              // A held Enter repeats; only a real second press leaves the song.
              if (!fresh) textRef.current?.focus()
              else if (!e.repeat) onDiscard('leave')
            } else if (
              fresh &&
              !typed &&
              ((e.key === 'Escape' && !listOpen) || (e.key === 'Backspace' && !e.repeat))
            ) {
              e.preventDefault()
              onDiscard('back')
            }
          }}
        />
      </div>
      <div className="part__body">
        {part.type === 'ending' && (
          <Segmented<EndingStyle>
            size="sm"
            label="How the song ends"
            value={part.ending ?? 'crash'}
            onChange={(ending) => onChange({ ending })}
            options={ENDINGS}
          />
        )}
        {/* A new block is a Note only until it's given a type. */}
        {part.type === 'note' && !fresh && (
          <ToggleChip pressed={!!part.remember} onChange={(remember) => onChange({ remember })}>
            Remember
          </ToggleChip>
        )}
        <AutoTextarea
          ref={textRef}
          data-nav="text"
          data-block-edit
          aria-label={info.label}
          enterKeyHint="next"
          placeholder={
            fresh
              ? 'Type what this part is, or press Enter again for the next song'
              : (placeholder ?? info.placeholder)
          }
          value={part.text}
          onChange={(e) => onChange({ text: e.target.value })}
          onKeyDown={(e) => {
            // ⇧Enter is a line break; Enter moves on.
            if (e.key !== 'Enter' || !plainKey(e) || composing(e)) return
            e.preventDefault()
            onEnter(e.currentTarget, e.currentTarget.value.trim() === '')
          }}
        />
      </div>
      {/* After the text, as it sits on screen: Tab goes picker, text, options. */}
      <div className="part__menu">
        <Menu
          label={`Options for ${info.label}`}
          items={[
            {
              label: 'Move up',
              icon: <IconArrowUp size={16} />,
              disabled: index === 0,
              onSelect: () => sortable.moveBy(part.id, -1),
            },
            {
              label: 'Move down',
              icon: <IconArrowDown size={16} />,
              disabled: index === count - 1,
              onSelect: () => sortable.moveBy(part.id, 1),
            },
            'separator',
            {
              label: `Remove ${info.label.toLowerCase()}`,
              icon: <IconTrash size={16} />,
              danger: true,
              onSelect: onRemove,
            },
          ]}
        />
      </div>
    </li>
  )
}
