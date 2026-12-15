import { useState, type Dispatch } from 'react'
import { IconArrowDown, IconArrowUp, IconArrowsExchange, IconPlus, IconTrash } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Menu, type MenuEntry } from '../../ui/Menu'
import { useToast } from '../../ui/Toast'
import { useSortable } from '../../ui/useSortable'
import SongCard from './SongCard'
import CueRow from './CueRow'
import AddTray from './AddTray'
import {
  CUE_PRESETS,
  cloneItem,
  newCue,
  newSong,
  songNumbers,
  suggestTransition,
  type Action,
  type Checklist,
  type ChecklistSet,
  type Item,
  type PartType,
} from '../../lib/checklist'

interface Props {
  checklist: Checklist
  set: ChecklistSet
  index: number
  /** What a new song starts with, from the skeleton template. */
  songParts: PartType[]
  dispatch: Dispatch<Action>
}

const itemName = (item: Item) =>
  item.kind === 'song' ? item.name.trim() || 'Untitled song' : item.label.trim() || 'Cue'

const CUE_OPTIONS = [...CUE_PRESETS, 'Other'].map((c) => ({ value: c, label: c }))

export default function SetBlock({ checklist, set, index, songParts, dispatch }: Props) {
  const toast = useToast()
  const [added, setAdded] = useState<string | null>(null)
  const title = set.title.trim() || 'Untitled set'
  const numbers = songNumbers(set)
  const songCount = set.items.filter((i) => i.kind === 'song').length
  const others = checklist.sets.filter((s) => s.id !== set.id)

  const items = useSortable({
    ids: set.items.map((i) => i.id),
    onMove: (from, to) => dispatch({ type: 'moveItem', setId: set.id, from, to }),
    describe: (id) => {
      const item = set.items.find((i) => i.id === id)
      return item ? itemName(item) : 'Item'
    },
  })

  function removeItem(item: Item) {
    const at = set.items.findIndex((i) => i.id === item.id)
    dispatch({ type: 'removeItem', itemId: item.id })
    toast('info', `Removed ${itemName(item)}`, {
      action: {
        label: 'Undo',
        onClick: () => dispatch({ type: 'addItem', setId: set.id, item, index: at }),
      },
    })
  }

  function removeSet() {
    dispatch({ type: 'removeSet', setId: set.id })
    toast('info', `Removed the ${title} set`, {
      action: { label: 'Undo', onClick: () => dispatch({ type: 'addSet', set, index }) },
    })
  }

  function add(item: Item) {
    setAdded(item.id)
    dispatch({ type: 'addItem', setId: set.id, item })
  }

  const moveTo = (item: Item): MenuEntry[] =>
    others.map((s) => ({
      label: `Move to ${s.title.trim() || 'Untitled set'}`,
      icon: <IconArrowsExchange size={16} />,
      onSelect: () => {
        dispatch({ type: 'moveItemToSet', itemId: item.id, toSetId: s.id })
        toast('info', `Moved ${itemName(item)} to ${s.title.trim() || 'Untitled set'}`)
      },
    }))

  const count =
    songCount === 0 ? 'No songs yet' : songCount === 1 ? '1 song' : `${songCount} songs`

  return (
    <section className="mdset" aria-label={title}>
      <div className="mdset__head">
        <input
          className="mdset__title"
          value={set.title}
          placeholder="Set name, e.g. Carols"
          aria-label="Set name"
          size={Math.max(8, set.title.length + 1)}
          onChange={(e) => dispatch({ type: 'updateSet', setId: set.id, title: e.target.value })}
        />
        <span className="mdset__count">{count}</span>
        <span className="mdset__rule" aria-hidden="true" />
        <Menu
          label={`Options for the ${title} set`}
          items={[
            {
              label: 'Move set up',
              icon: <IconArrowUp size={16} />,
              disabled: index === 0,
              onSelect: () => dispatch({ type: 'moveSet', from: index, to: index - 1 }),
            },
            {
              label: 'Move set down',
              icon: <IconArrowDown size={16} />,
              disabled: index === checklist.sets.length - 1,
              onSelect: () => dispatch({ type: 'moveSet', from: index, to: index + 1 }),
            },
            'separator',
            { label: 'Remove set', icon: <IconTrash size={16} />, danger: true, onSelect: removeSet },
          ]}
        />
      </div>

      {set.items.length > 0 && (
        <ol className="mdset__items">
          {set.items.map((item, i) => (
            <li key={item.id} className="mdset__item" {...items.itemProps(item.id)}>
              {item.kind === 'song' ? (
                <SongCard
                  song={item}
                  number={numbers.get(item.id)}
                  index={i}
                  count={set.items.length}
                  sortable={items}
                  moveTo={moveTo(item)}
                  transitionHint={
                    item.parts.some((p) => p.type === 'transition')
                      ? suggestTransition(checklist, item.id)
                      : null
                  }
                  autoFocus={item.id === added}
                  dispatch={dispatch}
                  onDuplicate={() => {
                    const copy = cloneItem(item)
                    dispatch({ type: 'addItem', setId: set.id, item: copy, index: i + 1 })
                  }}
                  onRemove={() => removeItem(item)}
                />
              ) : (
                <CueRow
                  cue={item}
                  index={i}
                  count={set.items.length}
                  sortable={items}
                  moveTo={moveTo(item)}
                  autoFocus={item.id === added}
                  onChange={(patch) => dispatch({ type: 'updateCue', cueId: item.id, patch })}
                  onRemove={() => removeItem(item)}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      <div className="mdset__foot">
        <Button
          size="sm"
          variant="ghost"
          className="addbtn"
          leftSection={<IconPlus size={16} aria-hidden="true" />}
          onClick={() => add(newSong(songParts))}
        >
          Add song
        </Button>
        <AddTray
          label="Add cue"
          groups={[{ options: CUE_OPTIONS }]}
          onPick={(label) => add(newCue(label === 'Other' ? '' : label))}
        />
      </div>
    </section>
  )
}
