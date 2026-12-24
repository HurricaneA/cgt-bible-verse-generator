import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  IconArrowDown,
  IconArrowUp,
  IconClockPlay,
  IconMusic,
  IconMusicOff,
  IconRowInsertTop,
  IconTrash,
} from '@tabler/icons-react'
import { AutoTextarea } from '../../ui/controls'
import { Combobox } from '../../ui/Combobox'
import { Menu } from '../../ui/Menu'
import { composing } from '../../ui/fieldNav'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import { afterPointer } from '../../ui/afterPointer'
import type { useSortable } from '../../ui/useSortable'
import Handle from '../checklist/Handle'
import { KEY_OPTIONS } from '../doc/keyOptions'
import { isTamil } from '../../lib/checklist'
import { isItem, type RunItem } from '../../lib/runsheet'
import { formatTime } from '../../lib/runsheet-time'
import { LengthField, TimeField } from './fields'
import StartsTip from './StartsTip'
import { useSheet } from './sheetContext'
import { deltaLabel, rowName } from './words'

interface Props {
  row: RunItem
  /** Its place in its section, for the sortable list. */
  index: number
  count: number
  sortable: ReturnType<typeof useSortable>
  /** The section it's in; null before the first section. */
  sectionId: string | null
  /** The service starts here and its section's band doesn't already say so. */
  serviceLine: boolean
  /** The first and last rows of the whole sheet: Move up / down stop there. */
  first: boolean
  last: boolean
}

/** Notes longer than this fold while the row isn't in hand; print shows all. */
const FOLD_LINES = 6

/** A row with nothing in it: Enter on its title leaves the section instead. */
const isEmpty = (r: RunItem) =>
  !r.title.trim() && !r.notes.trim() && !r.minutes && Object.values(r.cells).every((v) => !v.trim())

/**
 * One row of the timetable: its start time and length in the margin, the
 * title (and a song's key, in its own slot) and notes, then one cell per team
 * column. At rest the fields read as the printed sheet; the row in hand shows
 * their boxes and reverses its time.
 */
export default function RunRowView({ row, index, count, sortable, sectionId, serviceLine, first, last }: Props) {
  const s = useSheet()
  const { rs } = s
  const time = s.times.rows.get(row.id)
  const start = time?.start ?? rs.service
  const name = rowName(row)
  const label = row.title.trim() || (row.song ? 'Song' : 'Row')
  // Every field says which row and start time it belongs to, as a table's
  // row header would ("People, Countdown, 5:55am"): the wide layout is a grid
  // of fields, not a table, so the time travels in each name.
  const at = formatTime(start)
  const delta = s.deltas.get(row.id)
  const anchor = s.anchorId === row.id
  const [inHand, setInHand] = useState(false)
  const lenRef = useRef<HTMLInputElement>(null)
  const notesRef = useRef<HTMLTextAreaElement>(null)

  const update = (patch: Partial<RunItem>, field: string) =>
    s.edit({ type: 'updateRow', id: row.id, patch }, `${field}:${row.id}`)

  /** Enter from the row's last field: the next row's title, or a new row. */
  function onward() {
    const rows = rs.rows
    const i = rows.findIndex((r) => r.id === row.id)
    const next = rows[i + 1]
    if (next && isItem(next)) s.focus(next.id, 'title')
    else s.addRow({ after: row.id })
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.defaultPrevented || composing(e)) return
    const t = e.target as HTMLElement
    const field = t.dataset.field ?? (t.closest('.rs__key') ? 'key' : undefined)
    const plain = !(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)

    // The row itself, selected: Delete removes it, S starts the service here.
    if (t === e.currentTarget) {
      if (isRemoveKey(e)) {
        e.preventDefault()
        const next = afterRemoval(e.currentTarget)
        if (next) selectBlock(next)
        s.remove(row.id)
        return
      }
      if (plain && e.key.toLowerCase() === 's') {
        e.preventDefault()
        s.setAnchor(row)
        return
      }
    }

    // ⌥↑/⌥↓ at a section's edge crosses into the next section; inside one,
    // the sortable list moves it.
    if (e.altKey && !(e.ctrlKey || e.metaKey || e.shiftKey) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const up = e.key === 'ArrowUp'
      if ((up && index === 0) || (!up && index === count - 1)) {
        e.preventDefault()
        s.moveRow(row.id, up ? -1 : 1)
      }
      return
    }

    if (e.key !== 'Enter' || !plain) return
    if (field === 'title') {
      e.preventDefault()
      // Enter on an empty last row leaves the section, as Enter twice does in the checklist.
      if (isEmpty(row) && index === count - 1 && index > 0) {
        s.remove(row.id)
        s.leaveSection(sectionId)
        return
      }
      if (row.song) s.focus(row.id, 'key')
      else lenRef.current?.focus()
    } else if (field === 'key') {
      e.preventDefault()
      lenRef.current?.focus()
    } else if (field?.startsWith('cell:') || (field === 'notes' && !rs.columns.length)) {
      const cells = rs.columns.map((c) => `cell:${c.id}`)
      if (field === 'notes' || field === cells[cells.length - 1]) {
        e.preventDefault()
        onward()
      }
    }
  }

  // Long notes fold to six lines while the row isn't in hand: measured on a
  // hidden copy, since a textarea can't clamp its lines.
  const notes = row.notes
  const foldable = !inHand && notes.trim() !== ''
  const measureRef = useRef<HTMLDivElement>(null)
  const [folded, setFolded] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = measureRef.current
    if (!foldable || !el) {
      setFolded(null)
      return
    }
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 20
    const lines = Math.round(el.scrollHeight / lh)
    setFolded(lines > FOLD_LINES ? lines : null)
  }, [foldable, notes, s.stacked])

  /** The folded notes, opened for writing. */
  function openNotes() {
    setInHand(true)
    requestAnimationFrame(() => {
      const n = notesRef.current
      if (!n) return
      n.focus()
      n.setSelectionRange(n.value.length, n.value.length)
    })
  }

  const menu = [
    {
      label: 'Service starts here',
      icon: <IconClockPlay size={16} />,
      checked: anchor,
      onSelect: () => s.setAnchor(row),
    },
    row.song
      ? {
          label: 'Not a song',
          icon: <IconMusicOff size={16} />,
          onSelect: () => update({ song: false, key: '' }, 'song'),
        }
      : { label: 'Make this a song', icon: <IconMusic size={16} />, onSelect: () => update({ song: true }, 'song') },
    {
      // Above this row: it and the ones after it, up to the next section, go under the new name.
      label: 'Start a section here',
      icon: <IconRowInsertTop size={16} />,
      onSelect: () => s.addSection({ index: rs.rows.findIndex((r) => r.id === row.id) }),
    },
    'separator' as const,
    { label: 'Move up', icon: <IconArrowUp size={16} />, disabled: first, onSelect: () => s.moveRow(row.id, -1) },
    { label: 'Move down', icon: <IconArrowDown size={16} />, disabled: last, onSelect: () => s.moveRow(row.id, 1) },
    'separator' as const,
    { label: 'Remove', icon: <IconTrash size={16} />, danger: true, onSelect: () => s.remove(row.id) },
  ]

  return (
    <li className="rs__item" {...sortable.itemProps(row.id)} data-row-id={row.id}>
      <div
        className="rs__row"
        data-block="item"
        data-field="row"
        tabIndex={-1}
        aria-label={`${label}, ${at}`}
        data-song={row.song || undefined}
        data-anchor={serviceLine || undefined}
        data-inhand={inHand || undefined}
        onKeyDown={onKeyDown}
        onFocus={() => setInHand(true)}
        onBlur={(e) => {
          const row = e.currentTarget
          if (row.contains(e.relatedTarget as Node)) return
          // The row folds as it's put down; a press below it waits for its
          // click to land first, so what it pressed doesn't move away.
          afterPointer(() => {
            if (!row.contains(document.activeElement)) setInHand(false)
          })
        }}
      >
        <Handle name={name} {...sortable.handleProps(row.id)} />
        {serviceLine && <StartsTip className="rs__startlabel" />}

        <div className="rs__when">
          {delta ? (
            <span key={s.deltaNonce} className="rs__delta" aria-hidden="true">
              {deltaLabel(delta)}
            </span>
          ) : null}
          <TimeField start={start} service={rs.service} name={label} onCommit={(m) => s.setTimeAt(row, m)} />
          <LengthField
            ref={lenRef}
            minutes={row.minutes}
            name={label}
            onChange={(m, via) => s.setLength(row, m, via)}
            onEnter={() => {
              const n = notesRef.current
              if (n) {
                n.focus()
                n.setSelectionRange(n.value.length, n.value.length)
              }
            }}
          />
        </div>

        <div className="rs__detail">
          <div className="rs__titleline">
            <AutoTextarea
              className="rs__plain rs__title"
              lang={isTamil(row.title) ? 'ta' : undefined}
              data-nav="text"
              data-block-edit
              data-field="title"
              enterKeyHint="next"
              aria-label={`Title${row.song ? ' of the song' : ''}, ${at}`}
              placeholder={row.song ? 'Song' : 'What happens'}
              value={row.title}
              // A title is one line: line breaks typed or pasted become spaces.
              onChange={(e) => update({ title: e.target.value.replace(/\r?\n/g, ' ') }, 'title')}
            />
            {row.song && (
              <div className="rs__key song__key" data-empty={!row.key || undefined}>
                {/* The table's column head says it. */}
                {s.stacked && (
                  <span className="song__key-word" aria-hidden="true">
                    Key
                  </span>
                )}
                <Combobox
                  label={`Key of ${name}`}
                  hideLabel
                  placeholder="Key"
                  searchable
                  preferPrefix
                  commitOnTab
                  commitOnBlur
                  value={row.key || null}
                  options={KEY_OPTIONS}
                  onChange={(key) => key !== row.key && s.edit({ type: 'updateRow', id: row.id, patch: { key } })}
                  onCommit={(via) => via === 'enter' && lenRef.current?.focus()}
                />
              </div>
            )}
          </div>

          {foldable && (
            <div ref={measureRef} className="rs__notes-preview rs__notes-measure" aria-hidden="true">
              {notes}
            </div>
          )}
          {foldable && folded !== null ? (
            <>
              {/* Read-only while folded; a click, or Show all, puts the field back. */}
              {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
              <div className="rs__notes-preview" lang={isTamil(notes) ? 'ta' : undefined} onClick={openNotes}>
                {notes}
              </div>
              <button type="button" className="btn btn--ghost btn--sm addbtn rs__more" onClick={openNotes}>
                Show all {folded} lines
              </button>
            </>
          ) : (
            <AutoTextarea
              ref={notesRef}
              className="rs__plain rs__notes"
              lang={isTamil(notes) ? 'ta' : undefined}
              data-nav="text"
              data-field="notes"
              data-empty={!notes || undefined}
              enterKeyHint="next"
              aria-label={`Notes, ${name}, ${at}`}
              placeholder="Notes"
              value={notes}
              onChange={(e) => update({ notes: e.target.value }, 'notes')}
            />
          )}
        </div>

        {rs.columns.map((col, i) => {
          const value = row.cells[col.id] ?? ''
          const id = `${row.id}-c${i}`
          const colName = col.name.trim() || `Column ${i + 1}`
          return (
            <div key={col.id} className="rs__cell" data-empty={!value || undefined}>
              <label className="rs__cell-label" htmlFor={id}>
                {colName}
              </label>
              <AutoTextarea
                id={id}
                className="rs__plain"
                lang={isTamil(value) ? 'ta' : undefined}
                data-nav="text"
                data-field={`cell:${col.id}`}
                enterKeyHint="next"
                aria-label={`${colName}, ${name}, ${at}`}
                value={value}
                onChange={(e) => update({ cells: { [col.id]: e.target.value } }, `cell-${col.id}`)}
              />
            </div>
          )
        })}

        <div className="rs__tools">
          <Menu label={`Options for ${name}`} items={menu} />
        </div>
      </div>
    </li>
  )
}
