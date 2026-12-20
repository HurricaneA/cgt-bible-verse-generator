import { useEffect, useRef } from 'react'
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react'
import { AutoTextarea } from '../../ui/controls'
import { Combobox } from '../../ui/Combobox'
import { Menu } from '../../ui/Menu'
import { composing, focusField } from '../../ui/fieldNav'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import { announce } from '../../ui/announce'
import { MarginLabel, useMarginFit } from './MarginLabel'
import { PARTS } from '../../lib/checklist'
import {
  CUE_KINDS,
  SECTION_KINDS,
  isAdded,
  repeatOf,
  repeatableNames,
  sectionKind,
  sectionLabel,
  sectionPartType,
  sectionTitle,
  type ChordSheet,
} from '../../lib/chordsheet'

const plainKey = (e: React.KeyboardEvent) => !(e.shiftKey || e.altKey || e.ctrlKey || e.metaKey)

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

interface Props {
  sheet: ChordSheet
  index: number
  /** The intro's chords in the song's key, shown under its name. */
  chords?: string[]
  /** The first section shows an example of what's worth writing; the rest stay quiet. */
  first?: boolean
  /** The section the Markdown's caret is in, or the one last worked on here. */
  active?: boolean
  /** Changes when the Markdown's caret moves into this section: bring it into view. */
  reveal?: number
  /** Where focus goes when the row first appears. */
  autoFocus?: 'type' | 'text'
  onChange: (note: string) => void
  /** Chorus, Verse… picked for the section; for an added one, what it repeats or the cue. */
  onKind: (kind: string) => void
  /** Enter in the note. The song decides where that goes. */
  onEnter: (from: HTMLTextAreaElement, empty: boolean) => void
  /** Focus came into the row: the Markdown shows where it is. */
  onActivate: () => void
  onAddAfter: () => void
  /** Added sections only: the sheet's own stay in its order. */
  onMove: (by: -1 | 1) => void
  onRemove: () => void
  /** An added section left without a name or note: take it back out. */
  onDiscard: (then: 'back' | 'stay') => void
}

/**
 * One section of the song's chord sheet, as the card shows it: what it is and
 * the MD's note on it, which the sheet prints beside it.
 *
 * The sheet's own sections come from the PDF: most PDFs don't name them, so
 * the import guesses and the picker corrects it, and they keep the sheet's
 * order. Sections added here have no lines: a section sung again ("Chorus
 * again", printed "As above") or a cue between sections. Those can be moved
 * and removed.
 */
export default function SectionRow({
  sheet,
  index,
  chords,
  first,
  active,
  reveal,
  autoFocus,
  onChange,
  onKind,
  onEnter,
  onActivate,
  onAddAfter,
  onMove,
  onRemove,
  onDiscard,
}: Props) {
  const sections = sheet.sections
  const section = sections[index]
  const added = isAdded(section)
  // Not named yet: added here, or a bare `##` in the Markdown. Its picker starts empty.
  const unnamed = !section.name.trim()
  const fresh = added && unnamed
  const repeat = added ? repeatOf(sections, index) : undefined
  const title = fresh ? 'New section' : unnamed ? 'Unnamed section' : sectionTitle(sections, index)
  const rowRef = useRef<HTMLLIElement>(null)
  const typeRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (autoFocus === 'text') textRef.current?.focus()
    else if (autoFocus === 'type') typeRef.current?.querySelector('input')?.focus()
  }, [autoFocus])

  useEffect(() => {
    if (!reveal) return
    rowRef.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [reveal])

  const options = added ? addedOptions(sheet, section.name) : kindOptions(section.name)
  const value = unnamed ? null : added ? section.name.trim() : sectionKind(section.name)
  const kind = sectionKind(section.name)
  // What the margin shows: the picker's own words for the section.
  const shown = options.find((o) => o.value === value)?.label ?? ''
  const fit = useMarginFit(shown)

  const type = sectionPartType(section.name)
  const placeholder = added
    ? repeat
      ? 'e.g. Twice, a cappella the last time'
      : kind === 'Note' || fresh
        ? 'e.g. Key change to F'
        : 'e.g. Lead guitar, 4 bars'
    : !first
      ? 'Add a note'
      : type === 'note'
        ? 'Anything the band should know here'
        : PARTS[type].placeholder

  return (
    <li
      ref={rowRef}
      className="part part--section"
      data-added={added || undefined}
      data-active={active || undefined}
      data-label-above={fit.above || undefined}
      aria-label={/section$/i.test(title) ? title : `${title} section`}
      data-block="part"
      tabIndex={-1}
      onFocus={onActivate}
      onBlur={(e) => {
        // Left without a name or a note: nothing to keep.
        if (fresh && !section.note.trim() && !e.currentTarget.contains(e.relatedTarget as Node)) onDiscard('stay')
      }}
      onKeyDown={(e) => {
        // ⌥↑/↓ anywhere in the row is this section's, never the song's around
        // it. (A picker that's opening has taken the keys already.)
        const alt = e.altKey && !(e.ctrlKey || e.metaKey || e.shiftKey)
        if (alt && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.defaultPrevented) {
          e.preventDefault()
          e.stopPropagation()
          if (!added) {
            announce('Sections from the chord sheet keep the sheet’s order')
            return
          }
          // Moved in the page, the row can lose focus: put it back, caret and all.
          const el = document.activeElement instanceof HTMLElement ? document.activeElement : rowRef.current
          const field = el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el : null
          const caret = field ? ([field.selectionStart ?? 0, field.selectionEnd ?? 0] as const) : null
          onMove(e.key === 'ArrowUp' ? -1 : 1)
          requestAnimationFrame(() => {
            if (!el?.isConnected) return
            if (document.activeElement !== el) {
              el.focus({ preventScroll: true })
              if (field && caret) field.setSelectionRange(caret[0], caret[1])
            }
            el.scrollIntoView({ block: 'nearest' })
          })
          return
        }
        // Selected: Delete removes an added section (Undo in the toast).
        if (!isRemoveKey(e)) return
        e.preventDefault()
        e.stopPropagation()
        if (!added) {
          announce('Sections from the chord sheet can’t be removed; remove the chord sheet from the song’s menu instead')
          return
        }
        const next = afterRemoval(e.currentTarget)
        if (next) selectBlock(next)
        onRemove()
      }}
    >
      <div className="part__type part__section" ref={typeRef}>
        <Combobox
          className="part__picker"
          label={fresh ? 'What this section is' : `What ${title} is`}
          hideLabel
          searchable
          preferPrefix
          commitOnTab
          placeholder={added ? 'Again, or a cue…' : 'Chorus, Verse…'}
          value={value}
          options={options}
          onChange={(k) => k !== value && onKind(k)}
          // Picked with Enter or a tap: on to the note. Tab moves on by itself.
          onCommit={(via) => via !== 'tab' && textRef.current?.focus()}
          // Typed words that aren't a kind are the note, so nothing typed is lost.
          onNoMatch={(typed) => {
            onChange(section.note.trim() ? `${section.note.trimEnd()} ${typed}` : typed)
            requestAnimationFrame(() => textRef.current && focusField(textRef.current, 'end'))
          }}
          onKeyDown={(e) => {
            if (composing(e) || !plainKey(e)) return
            const listOpen = e.currentTarget.getAttribute('aria-expanded') === 'true'
            const typed = e.currentTarget.value !== ''
            if (e.key === 'Enter' && !listOpen) {
              e.preventDefault()
              textRef.current?.focus()
            } else if (fresh && !typed && ((e.key === 'Escape' && !listOpen) || (e.key === 'Backspace' && !e.repeat))) {
              e.preventDefault()
              onDiscard('back')
            }
          }}
        />
        <MarginLabel text={shown} textRef={fit.ref} />
        {chords && chords.length > 0 && (
          <span className="part__section-chords" aria-label={`Chords ${chords.join(' ')}`}>
            {chords.join(' ')}
          </span>
        )}
      </div>
      <div className="part__body">
        <AutoTextarea
          ref={textRef}
          data-nav="text"
          data-block-edit
          aria-label={`Note for ${title}`}
          enterKeyHint="next"
          placeholder={placeholder}
          value={section.note}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // ⇧Enter is a line break; Enter moves on.
            if (e.key !== 'Enter' || !plainKey(e) || composing(e)) return
            e.preventDefault()
            onEnter(e.currentTarget, e.currentTarget.value.trim() === '')
          }}
        />
      </div>
      <div className="part__menu">
        <Menu
          label={`Options for ${title}`}
          items={[
            { label: 'Add a section after', icon: <IconPlus size={16} />, onSelect: onAddAfter },
            ...(added
              ? ([
                  {
                    label: 'Move up',
                    icon: <IconArrowUp size={16} />,
                    disabled: index === 0,
                    onSelect: () => onMove(-1),
                  },
                  {
                    label: 'Move down',
                    icon: <IconArrowDown size={16} />,
                    disabled: index === sections.length - 1,
                    onSelect: () => onMove(1),
                  },
                  'separator',
                  {
                    label: `Remove ${fresh ? 'this section' : title}`,
                    icon: <IconTrash size={16} />,
                    danger: true,
                    onSelect: onRemove,
                  },
                ] as const)
              : []),
          ]}
        />
      </div>
    </li>
  )
}

/** A section from the sheet: what it is, by Sengine's names; one typed in the Markdown stays as itself. */
function kindOptions(name: string) {
  const kind = sectionKind(name)
  if (!kind.trim()) return SECTION_KINDS.map((k) => ({ value: k, label: k }))
  const kinds: string[] = SECTION_KINDS.includes(kind as (typeof SECTION_KINDS)[number])
    ? [...SECTION_KINDS]
    : [kind, ...SECTION_KINDS]
  // The current kind reads as the section's full name ("Verse 2").
  return kinds.map((k) => ({ value: k, label: k === kind ? sectionLabel(name) : k }))
}

/** An added section: a section of the sheet sung again, or a cue. */
function addedOptions(sheet: ChordSheet, name: string) {
  const again = repeatableNames(sheet)
  const taken = new Set(again.map((n) => n.toLowerCase()))
  const options = [
    ...again.map((n) => ({ value: n, label: `${sectionLabel(n)} again`, sub: 'Sing again' })),
    ...CUE_KINDS.filter((k) => !taken.has(k.toLowerCase())).map((k) => ({ value: k, label: k, sub: 'Cue' })),
  ]
  const current = name.trim()
  if (current && !options.some((o) => o.value === current)) options.unshift({ value: current, label: current, sub: 'Cue' })
  return options
}
