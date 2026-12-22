import { useEffect, useRef } from 'react'
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { Button, IconButton } from '../../ui/Button'
import { Checkbox } from '../../ui/controls'
import {
  DEFAULT_COLUMNS,
  MAX_COLUMNS,
  isItem,
  newColumn,
  type Runsheet,
  type RunsheetAction,
  type RunsheetTemplate,
} from '../../lib/runsheet'
import { plural } from './words'

interface Props {
  id: string
  rs: Runsheet
  template: RunsheetTemplate
  edit: (a: RunsheetAction | RunsheetAction[], group?: string) => void
  saveTemplate: (t: RunsheetTemplate) => void
  /** The page's toast for an edit: its Undo is history's, then focus goes to the first of `focus` found. */
  toastEdit: (message: string, focus: string[]) => void
  onClose: () => void
}

const names = (rs: Runsheet) => rs.columns.map((c) => c.name.trim())
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * The team columns: rename, move, remove (with Undo) and add, up to six.
 * Time and Detail always come first. The columns belong to the runsheet;
 * one checkbox makes them the default for new ones.
 */
export default function ColumnTray({ id, rs, template, edit, saveTemplate, toastEdit, onClose }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const added = useRef<string | null>(null)
  const cols = rs.columns
  const isDefault = same(names(rs), template.columns.map((c) => c.trim()))

  // A column just added takes focus, so its name can be typed.
  useEffect(() => {
    if (!added.current) return
    root.current?.querySelector<HTMLInputElement>(`[data-col="${added.current}"]`)?.focus()
    added.current = null
  })

  function remove(i: number) {
    const col = cols[i]
    const filled = rs.rows.filter(isItem).filter((r) => (r.cells[col.id] ?? '').trim())
    edit({ type: 'removeColumn', id: col.id })
    const label = col.name.trim() || `Column ${i + 1}`
    // Undo puts the column back where it was, with its entries; focus goes to its name.
    toastEdit(
      filled.length
        ? `Removed the ${label} column and its ${plural(filled.length, 'entry', 'entries')}.`
        : `Removed the ${label} column.`,
      [`.rs__coltray [data-col="${col.id}"]`, '.rs__colname-input'],
    )
  }

  return (
    <div
      className="tray rs__coltray"
      id={id}
      ref={root}
      role="group"
      aria-labelledby={`${id}-title`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="tray__head">
        <span className="tray__title" id={`${id}-title`}>
          Columns
        </span>
        <IconButton label="Close columns" onClick={onClose}>
          <IconX size={16} aria-hidden="true" />
        </IconButton>
      </div>
      <p className="mdsetup__hint">Time and Detail always come first. Top to bottom here is left to right on the sheet.</p>
      <ol className="rs__collist">
        <li className="rs__colrow rs__colrow--fixed">
          <span className="rs__colfixed">Time</span>
        </li>
        <li className="rs__colrow rs__colrow--fixed">
          <span className="rs__colfixed">Detail</span>
        </li>
        {cols.map((col, i) => {
          const label = col.name.trim() || `Column ${i + 1}`
          return (
            <li key={col.id} className="rs__colrow">
              <input
                className="input"
                data-col={col.id}
                aria-label={`Column ${i + 1} name`}
                placeholder="Column name"
                value={col.name}
                onChange={(e) => edit({ type: 'renameColumn', id: col.id, name: e.target.value }, `col:${col.id}`)}
              />
              <span className="rs__colrow-tools">
                <IconButton
                  label={`Move ${label} up`}
                  disabled={i === 0}
                  onClick={() => edit({ type: 'moveColumn', id: col.id, by: -1 })}
                >
                  <IconArrowUp size={16} aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={`Move ${label} down`}
                  disabled={i === cols.length - 1}
                  onClick={() => edit({ type: 'moveColumn', id: col.id, by: 1 })}
                >
                  <IconArrowDown size={16} aria-hidden="true" />
                </IconButton>
                <IconButton label={`Remove ${label}`} onClick={() => remove(i)}>
                  <IconTrash size={16} aria-hidden="true" />
                </IconButton>
              </span>
            </li>
          )
        })}
      </ol>
      <div className="rs__colactions">
        <Button
          variant="ghost"
          size="sm"
          className="addbtn"
          disabled={cols.length >= MAX_COLUMNS}
          leftSection={<IconPlus size={16} aria-hidden="true" />}
          onClick={() => {
            const column = newColumn('')
            added.current = column.id
            edit({ type: 'addColumn', column })
          }}
        >
          Add a column
        </Button>
        {cols.length >= MAX_COLUMNS && <span className="mdsetup__hint">Six is the most a landscape page holds.</span>}
      </div>
      <Checkbox
        checked={isDefault}
        // Unticked, new runsheets go back to the usual teams.
        onChange={(on) => saveTemplate({ ...template, columns: on ? names(rs) : [...DEFAULT_COLUMNS] })}
      >
        Use these columns for new runsheets
      </Checkbox>
      <p className="mdsetup__hint">These columns belong to this runsheet. Removing one that has entries can be undone.</p>
    </div>
  )
}
