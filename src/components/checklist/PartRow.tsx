import { useEffect, useRef } from 'react'
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react'
import { AutoTextarea, Segmented, ToggleChip } from '../../ui/controls'
import { Combobox, type Option } from '../../ui/Combobox'
import { Menu } from '../../ui/Menu'
import { composing, focusField } from '../../ui/fieldNav'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import Handle from './Handle'
import { MarginLabel, useMarginFit } from './MarginLabel'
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
const TYPE_OPTIONS: Option[] = PART_ORDER.map((t) => ({
  value: t,
  label: PARTS[t].label,
  keywords: PARTS[t].longLabel,
}))

const plainKey = (e: React.KeyboardEvent) => !(e.shiftKey || e.altKey || e.ctrlKey || e.metaKey)

/** A fresh block's picker value that makes it a section of the song's chord sheet instead. */
export const SECTION_PICK = 'section:'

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
  /**
   * What a fresh block can become, when it isn't every part type: on a song
   * with a chord sheet, also a section sung again or a cue (values starting
   * with SECTION_PICK), which onSection makes instead.
   */
  freshOptions?: Option[]
  onSection?: (name: string) => void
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
  freshOptions,
  onSection,
  onChange,
  onRemove,
  onEnter,
  onDiscard,
  onSettle,
}: Props) {
  const info = PARTS[part.type]
  const typeRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  // Picked to be a section: this block is on its way out, so nothing moves into it.
  const becameSection = useRef(false)
  const { onKeyDown: moveKeys, ...item } = sortable.itemProps(part.id)
  // What the margin shows: the part's name, none while it's a new block.
  const shown = fresh ? '' : info.label
  const fit = useMarginFit(shown)

  /** On to the note, once the row shows it (a fresh block hides it until it has a type). */
  function toText() {
    requestAnimationFrame(() => {
      const t = textRef.current
      if (t && !becameSection.current) focusField(t, 'end')
    })
  }

  useEffect(() => {
    if (autoFocus === 'text') textRef.current?.focus()
    else if (autoFocus === 'type') typeRef.current?.querySelector('input')?.focus()
  }, [autoFocus])

  return (
    <li
      className="part"
      data-fresh={fresh || undefined}
      data-remember={part.remember || undefined}
      data-label-above={fit.above || undefined}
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
          // A new block's hint sits where the caret is: what to type, and
          // (under it, so a phone shows it whole) how to finish the song.
          placeholder={fresh ? 'Type what this part is' : 'Part…'}
          hint={fresh ? 'Or press Enter again for the next song' : undefined}
          value={fresh ? null : part.type}
          options={fresh && freshOptions ? freshOptions : TYPE_OPTIONS}
          onChange={(value) => {
            if (value.startsWith(SECTION_PICK)) {
              becameSection.current = true
              onSection?.(value.slice(SECTION_PICK.length))
              return
            }
            onChange(retype(part, value as PartType))
            onSettle()
          }}
          // Chosen with Enter or a tap: on to the text. Tab moves on by itself.
          onCommit={(via) => via !== 'tab' && toText()}
          // Typed words that aren't a part are the note: the block stays a
          // Note (or what it was) and the words move into its text.
          onNoMatch={(typed) => {
            onChange({ text: part.text.trim() ? `${part.text.trimEnd()} ${typed}` : typed })
            onSettle()
            toText()
          }}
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
            } else if (e.key === 'Tab' && fresh && !typed && !listOpen) {
              // Nothing typed: it's a Note, and Tab goes on to its text as before.
              e.preventDefault()
              onSettle()
              toText()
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
        <MarginLabel text={shown} textRef={fit.ref} />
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
          placeholder={placeholder ?? info.placeholder}
          value={part.text}
          onChange={(e) => onChange({ text: e.target.value })}
          onKeyDown={(e) => {
            if (!plainKey(e) || composing(e)) return
            // An empty Note with nothing in it: Backspace takes it out, as it
            // would an empty bullet, and goes back to the field before.
            if (
              e.key === 'Backspace' &&
              !e.repeat &&
              e.currentTarget.value === '' &&
              part.type === 'note' &&
              !part.remember
            ) {
              e.preventDefault()
              onDiscard('back')
              return
            }
            // ⇧Enter is a line break; Enter moves on.
            if (e.key !== 'Enter') return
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
