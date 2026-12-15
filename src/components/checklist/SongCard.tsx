import { useState, type Dispatch } from 'react'
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconCopy,
  IconTrash,
} from '@tabler/icons-react'
import { Combobox } from '../../ui/Combobox'
import { IconButton } from '../../ui/Button'
import { AutoTextarea } from '../../ui/controls'
import { Menu, type MenuEntry } from '../../ui/Menu'
import { useToast } from '../../ui/Toast'
import { useSortable } from '../../ui/useSortable'
import Handle from './Handle'
import PartRow from './PartRow'
import AddTray, { type TrayGroup } from './AddTray'
import {
  KEYS,
  PARTS,
  PART_ORDER,
  newPart,
  type Action,
  type PartType,
  type Song,
} from '../../lib/checklist'

const KEY_OPTIONS = [{ value: '', label: 'Not set' }, ...KEYS.map((k) => ({ value: k, label: k }))]

const PART_GROUPS: TrayGroup<PartType>[] = [
  {
    title: 'Song parts',
    options: PART_ORDER.filter((t) => PARTS[t].group === 'song').map((t) => ({
      value: t,
      label: PARTS[t].label,
    })),
  },
  {
    title: 'Cues and notes',
    options: PART_ORDER.filter((t) => PARTS[t].group === 'cue').map((t) => ({
      value: t,
      label: PARTS[t].longLabel ?? PARTS[t].label,
    })),
  },
]

interface Props {
  song: Song
  number?: number
  index: number
  count: number
  sortable: ReturnType<typeof useSortable>
  moveTo: MenuEntry[]
  transitionHint: string | null
  autoFocus?: boolean
  dispatch: Dispatch<Action>
  onDuplicate: () => void
  onRemove: () => void
}

export default function SongCard({
  song,
  number,
  index,
  count,
  sortable,
  moveTo,
  transitionHint,
  autoFocus,
  dispatch,
  onDuplicate,
  onRemove,
}: Props) {
  const toast = useToast()
  const [added, setAdded] = useState<string | null>(null)
  const name = song.name.trim() || (number ? `song ${number}` : 'this song')
  const collapsed = !!song.collapsed

  const parts = useSortable({
    ids: song.parts.map((p) => p.id),
    onMove: (from, to) => dispatch({ type: 'movePart', songId: song.id, from, to }),
    describe: (id) => PARTS[song.parts.find((p) => p.id === id)?.type ?? 'note'].label,
  })

  function removePart(partId: string) {
    const index = song.parts.findIndex((p) => p.id === partId)
    const part = song.parts[index]
    if (!part) return
    dispatch({ type: 'removePart', songId: song.id, partId })
    toast('info', `Removed ${PARTS[part.type].label.toLowerCase()} from ${name}`, {
      action: {
        label: 'Undo',
        onClick: () => dispatch({ type: 'addPart', songId: song.id, part, index }),
      },
    })
  }

  return (
    <article className="song" data-collapsed={collapsed || undefined} aria-label={song.name.trim() || `Song ${number ?? ''}`.trim()}>
      <div className="song__head">
        <Handle name={name} {...sortable.handleProps(song.id)} />
        {number !== undefined && (
          <span className="song__num tnum" aria-hidden="true">
            {number}
          </span>
        )}
        {/* A textarea so a long name wraps on a phone instead of being cut
            off; Enter and pasted line breaks are kept out. */}
        <AutoTextarea
          className="song__name"
          value={song.name}
          placeholder="Song name"
          aria-label={number ? `Song ${number} name` : 'Song name'}
          autoFocus={autoFocus}
          enterKeyHint="done"
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          onChange={(e) =>
            dispatch({
              type: 'updateSong',
              songId: song.id,
              patch: { name: e.target.value.replace(/\s*\n\s*/g, ' ') },
            })
          }
        />
        <div className="song__key">
          <Combobox
            label={`Key of ${name}`}
            hideLabel
            placeholder="Key"
            searchable
            value={song.key || null}
            options={KEY_OPTIONS}
            onChange={(key) => dispatch({ type: 'updateSong', songId: song.id, patch: { key } })}
          />
        </div>
        <div className="song__tools">
          <IconButton
            label={collapsed ? `Show parts of ${name}` : `Hide parts of ${name}`}
            aria-expanded={!collapsed}
            className="song__toggle"
            onClick={() =>
              dispatch({ type: 'updateSong', songId: song.id, patch: { collapsed: !collapsed } })
            }
          >
            <IconChevronDown size={18} />
          </IconButton>
          <Menu
            label={`Options for ${name}`}
            items={[
              {
                label: 'Move up',
                icon: <IconArrowUp size={16} />,
                disabled: index === 0,
                onSelect: () => sortable.moveBy(song.id, -1),
              },
              {
                label: 'Move down',
                icon: <IconArrowDown size={16} />,
                disabled: index === count - 1,
                onSelect: () => sortable.moveBy(song.id, 1),
              },
              ...moveTo,
              { label: 'Duplicate', icon: <IconCopy size={16} />, onSelect: onDuplicate },
              'separator',
              { label: 'Remove song', icon: <IconTrash size={16} />, danger: true, onSelect: onRemove },
            ]}
          />
        </div>
      </div>

      {collapsed ? (
        <p className="song__summary">
          {/* On a phone the key picker hides while collapsed; the key moves here. */}
          {song.key && <span className="song__summary-key">Key {song.key} · </span>}
          {song.parts.length
            ? song.parts.map((p) => PARTS[p.type].label).join(' · ')
            : 'No parts yet'}
        </p>
      ) : (
        <div className="song__body">
          {song.parts.length > 0 && (
            <ol className="parts" aria-label={`Parts of ${name}`}>
              {song.parts.map((p, i) => (
                <PartRow
                  key={p.id}
                  part={p}
                  index={i}
                  count={song.parts.length}
                  sortable={parts}
                  autoFocus={p.id === added}
                  placeholder={
                    p.type === 'transition' && transitionHint ? `e.g. ${transitionHint}` : undefined
                  }
                  onChange={(patch) =>
                    dispatch({ type: 'updatePart', songId: song.id, partId: p.id, patch })
                  }
                  onRemove={() => removePart(p.id)}
                />
              ))}
            </ol>
          )}
          <AddTray
            label="Add part"
            groups={PART_GROUPS}
            onPick={(type) => {
              const part = newPart(type)
              setAdded(part.id)
              dispatch({ type: 'addPart', songId: song.id, part })
            }}
          />
        </div>
      )}
    </article>
  )
}
