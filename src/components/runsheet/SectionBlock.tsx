import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import { composing } from '../../ui/fieldNav'
import { useSortable } from '../../ui/useSortable'
import type { RunItem, RunSection } from '../../lib/runsheet'
import { formatMinutes, formatRange, formatTime, sectionSpan } from '../../lib/runsheet-time'
import RunRowView from './RunRowView'
import StartsTip from './StartsTip'
import { useSheet } from './sheetContext'
import { rowName } from './words'

interface Props {
  /** Null for rows before the first section, which have no heading. */
  section: RunSection | null
  rows: RunItem[]
  /** Its place among the sections, for Move up / down. */
  index: number
  sections: number
}

/**
 * A section of the timetable: a 3px rule, its name in set capitals with its
 * range ("5:45 – 5:55am · 10 min"), its rows, and "Add a row" under them.
 */
export default function SectionBlock({ section, rows, index, sections }: Props) {
  const s = useSheet()
  const { rs } = s
  const ids = rows.map((r) => r.id)
  const sortable = useSortable({
    ids,
    describe: (id) => rowName(rows.find((r) => r.id === id) ?? rows[0]),
    onMove: (from, to) => {
      const target = rs.rows.findIndex((r) => r.id === ids[to])
      s.edit({ type: 'moveRow', id: ids[from], to: target })
    },
  })

  const span = section ? sectionSpan(rs, section.id, s.times) : null
  const range = span ? (span.minutes > 0 ? formatRange(span.start, span.end) : formatTime(span.start)) : ''
  const length = span && span.minutes > 0 ? formatMinutes(span.minutes) : ''
  // The service starts on this section's first row: its line says so, and the
  // row draws no line of its own (a second rule under the heading reads as
  // another heading).
  const startsHere = !!section && rows[0]?.id === s.anchorId
  const name = section ? section.title.trim() || 'Section' : ''
  const allItems = rs.rows.filter((r) => r.kind === 'item')
  const firstItem = allItems[0]?.id
  const lastItem = allItems[allItems.length - 1]?.id

  const list = (
    <ol className="rs__rows" aria-label={section ? name : 'Before the first section'}>
      {rows.map((row, i) => (
        <RunRowView
          key={row.id}
          row={row}
          index={i}
          count={rows.length}
          sortable={sortable}
          sectionId={section?.id ?? null}
          serviceLine={row.id === s.anchorId && !startsHere}
          first={row.id === firstItem}
          last={row.id === lastItem}
        />
      ))}
    </ol>
  )

  const foot = (
    <div className="rs__secfoot">
      <Button
        variant="ghost"
        size="sm"
        className="addbtn"
        data-block-nav
        leftSection={<IconPlus size={16} aria-hidden="true" />}
        onClick={() => s.addRow(section ? { endOf: section.id } : { index: rows.length })}
        aria-label={section ? `Add a row to ${name}` : 'Add a row'}
      >
        Add a row
      </Button>
    </div>
  )

  if (!section) {
    return (
      <div className="rs__section rs__section--lead">
        {list}
        {foot}
      </div>
    )
  }

  return (
    <section
      className="rs__section"
      data-block="set"
      tabIndex={-1}
      aria-label={`${name} section`}
      data-section-id={section.id}
      onKeyDown={(e) => {
        if (isRemoveKey(e)) {
          e.preventDefault()
          const next = afterRemoval(e.currentTarget)
          if (next) selectBlock(next)
          s.remove(section.id)
          return
        }
        if (
          e.target === e.currentTarget &&
          e.altKey &&
          !(e.ctrlKey || e.metaKey || e.shiftKey) &&
          (e.key === 'ArrowUp' || e.key === 'ArrowDown')
        ) {
          e.preventDefault()
          s.moveSection(section.id, e.key === 'ArrowUp' ? -1 : 1)
        }
      }}
    >
      <div className="rs__sechead">
        <div className="rs__secline">
          <input
            className="mdset__title"
            data-nav="line"
            data-section-title
            enterKeyHint="next"
            aria-label="Section name"
            placeholder="Section name"
            value={section.title}
            onChange={(e) => s.edit({ type: 'updateRow', id: section.id, patch: { title: e.target.value } }, `title:${section.id}`)}
            onKeyDown={(e) => {
              // Enter goes on to the section's first row, or makes one.
              if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || composing(e)) return
              e.preventDefault()
              if (rows[0]) s.focus(rows[0].id, 'title')
              else s.addRow({ endOf: section.id })
            }}
          />
          <span className="mdset__count">
            {range}
            {length && ` · ${length}`}
          </span>
          {startsHere && (
            <span className="rs__secstarts">
              <span aria-hidden="true">·</span>
              <StartsTip className="rs__startlabel rs__startlabel--inline" label="Service starts here" />
            </span>
          )}
        </div>
        <div className="rs__tools">
          <Menu
            label={`Options for the ${name} section`}
            items={[
              {
                label: 'Add a row',
                icon: <IconPlus size={16} />,
                onSelect: () => s.addRow({ endOf: section.id }),
              },
              'separator',
              {
                label: 'Move up',
                icon: <IconArrowUp size={16} />,
                disabled: index === 0,
                onSelect: () => s.moveSection(section.id, -1),
              },
              {
                label: 'Move down',
                icon: <IconArrowDown size={16} />,
                disabled: index === sections - 1,
                onSelect: () => s.moveSection(section.id, 1),
              },
              'separator',
              {
                label: rows.length ? 'Remove the section and its rows' : 'Remove the section',
                icon: <IconTrash size={16} />,
                danger: true,
                onSelect: () => s.remove(section.id),
              },
            ]}
          />
        </div>
      </div>
      {list}
      {foot}
    </section>
  )
}
