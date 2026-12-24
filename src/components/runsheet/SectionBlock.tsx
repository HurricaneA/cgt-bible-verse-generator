import {
  IconArrowDown,
  IconArrowUp,
  IconClockPlay,
  IconPlus,
  IconRowInsertBottom,
  IconTrash,
} from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import { composing } from '../../ui/fieldNav'
import { useSortable } from '../../ui/useSortable'
import type { RowPlace, RunItem, RunSection } from '../../lib/runsheet'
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
 * A section of the timetable: a band of the cloth across every column with
 * its name in set capitals, its rows, and "Add a row" and "Add a section"
 * under them. A section has no time of its own: its rows carry on from the
 * ones before it, so the band shows none.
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

  // The service starts on this section's first row: its band says so, and the
  // row draws no line of its own (a rule under the band reads as another
  // heading).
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

  /** The end of this section: where its new rows go, and a section after it. */
  const end: RowPlace = section ? { endOf: section.id } : { index: rows.length }
  // Under the last section, the foot of the page has "Add a section" already.
  const last = section ? index === sections - 1 : sections === 0

  const foot = (
    <div className="rs__secfoot">
      <Button
        variant="ghost"
        size="sm"
        className="addbtn"
        data-block-nav
        leftSection={<IconPlus size={16} aria-hidden="true" />}
        onClick={() => s.addRow(end)}
        aria-label={section ? `Add a row to ${name}` : 'Add a row'}
      >
        Add a row
      </Button>
      {!last && (
        <Button
          variant="ghost"
          size="sm"
          className="addbtn"
          data-block-nav
          leftSection={<IconRowInsertBottom size={16} aria-hidden="true" />}
          onClick={() => s.addSection(end)}
          aria-label={section ? `Add a section after ${name}` : 'Add a section'}
        >
          Add a section
        </Button>
      )}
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
      <div className="rs__sechead on-cloth">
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
              else s.addRow(end)
            }}
          />
          {startsHere && (
            <span className="rs__secstarts">
              <IconClockPlay size={16} aria-hidden="true" />
              <StartsTip className="rs__startlabel rs__startlabel--inline" label="Service starts here" />
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="addbtn rs__secadd"
            leftSection={<IconPlus size={16} aria-hidden="true" />}
            onClick={() => s.addRow(end)}
            aria-label={`Add a row to ${name}`}
          >
            Add a row
          </Button>
        </div>
        <div className="rs__tools">
          <Menu
            label={`Options for the ${name} section`}
            items={[
              {
                label: 'Add a row',
                icon: <IconPlus size={16} />,
                onSelect: () => s.addRow(end),
              },
              {
                label: 'Add a section below',
                icon: <IconRowInsertBottom size={16} />,
                onSelect: () => s.addSection(end),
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
                disabled: last,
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
