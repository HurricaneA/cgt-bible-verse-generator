import { useEffect, useId, useRef } from 'react'
import { IconArrowDown, IconArrowUp, IconTrash, IconAlertCircle } from '@tabler/icons-react'
import { AutoTextarea, Segmented, ToggleChip } from '../../ui/controls'
import { Menu } from '../../ui/Menu'
import Handle from './Handle'
import { PARTS, ENDINGS, type EndingStyle, type Part } from '../../lib/checklist'
import type { useSortable } from '../../ui/useSortable'

type Sortable = ReturnType<typeof useSortable>

interface Props {
  part: Part
  index: number
  count: number
  sortable: Sortable
  /** Replaces the catalogue placeholder, e.g. a key-aware transition hint. */
  placeholder?: string
  autoFocus?: boolean
  onChange: (patch: Partial<Omit<Part, 'id'>>) => void
  onRemove: () => void
}

export default function PartRow({
  part,
  index,
  count,
  sortable,
  placeholder,
  autoFocus,
  onChange,
  onRemove,
}: Props) {
  const info = PARTS[part.type]
  const labelId = useId()
  const textRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (autoFocus) textRef.current?.focus()
  }, [autoFocus])

  return (
    <li className="part" data-remember={part.remember || undefined} {...sortable.itemProps(part.id)}>
      <Handle name={info.label} {...sortable.handleProps(part.id)} />
      <span className="part__label" id={labelId}>
        {part.remember && <IconAlertCircle size={15} aria-hidden="true" />}
        {info.label}
      </span>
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
        {part.type === 'note' && (
          <ToggleChip pressed={!!part.remember} onChange={(remember) => onChange({ remember })}>
            Remember
          </ToggleChip>
        )}
        <AutoTextarea
          ref={textRef}
          aria-labelledby={labelId}
          placeholder={placeholder ?? info.placeholder}
          value={part.text}
          onChange={(e) => onChange({ text: e.target.value })}
        />
      </div>
    </li>
  )
}
