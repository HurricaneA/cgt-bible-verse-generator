import { useEffect, useRef } from 'react'
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react'
import { AutoTextarea } from '../../ui/controls'
import { Menu, type MenuEntry } from '../../ui/Menu'
import Handle from './Handle'
import { MarginLabel, useMarginFit } from './MarginLabel'
import type { Cue } from '../../lib/checklist'
import type { useSortable } from '../../ui/useSortable'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'

interface Props {
  cue: Cue
  index: number
  count: number
  sortable: ReturnType<typeof useSortable>
  moveTo: MenuEntry[]
  autoFocus?: boolean
  onChange: (patch: Partial<Omit<Cue, 'kind' | 'id'>>) => void
  onRemove: () => void
}

/** A moment in the service that isn't a song: Announcement, Mingle time… */
export default function CueRow({ cue, index, count, sortable, moveTo, autoFocus, onChange, onRemove }: Props) {
  const name = cue.label.trim() || 'cue'
  const labelRef = useRef<HTMLInputElement>(null)
  const fit = useMarginFit(cue.label.trim())

  useEffect(() => {
    if (autoFocus) labelRef.current?.focus()
  }, [autoFocus])

  return (
    <div
      className="cue"
      role="group"
      aria-label={cue.label.trim() || 'Cue'}
      data-label-above={fit.above || undefined}
      data-block="item"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (!isRemoveKey(e)) return
        e.preventDefault()
        const next = afterRemoval(e.currentTarget)
        if (next) selectBlock(next)
        onRemove()
      }}
    >
      <Handle name={name} {...sortable.handleProps(cue.id)} />
      <div className="cue__name">
        <input
          ref={labelRef}
          className="cue__label"
          data-nav="line"
          data-block-edit
          enterKeyHint="next"
          value={cue.label}
          placeholder="Cue name"
          aria-label="Cue name"
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <MarginLabel text={cue.label.trim()} textRef={fit.ref} />
      </div>
      <AutoTextarea
        className="cue__text"
        data-nav="text"
        enterKeyHint="next"
        aria-label={`${cue.label.trim() || 'Cue'} notes`}
        placeholder="e.g. Pads in F under the announcements"
        value={cue.text}
        onChange={(e) => onChange({ text: e.target.value })}
      />
      {/* After the notes, as it sits on a wide screen: Tab goes name, notes, options. */}
      <div className="cue__menu">
        <Menu
          label={`Options for ${name}`}
          items={[
            {
              label: 'Move up',
              icon: <IconArrowUp size={16} />,
              disabled: index === 0,
              onSelect: () => sortable.moveBy(cue.id, -1),
            },
            {
              label: 'Move down',
              icon: <IconArrowDown size={16} />,
              disabled: index === count - 1,
              onSelect: () => sortable.moveBy(cue.id, 1),
            },
            ...moveTo,
            'separator',
            { label: 'Remove cue', icon: <IconTrash size={16} />, danger: true, onSelect: onRemove },
          ]}
        />
      </div>
    </div>
  )
}
