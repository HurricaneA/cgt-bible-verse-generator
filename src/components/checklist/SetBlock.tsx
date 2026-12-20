import { useLayoutEffect, useRef, useState, type Dispatch, type KeyboardEvent } from 'react'
import {
  IconArrowDown,
  IconArrowUp,
  IconArrowsExchange,
  IconLayoutList,
  IconListDetails,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Menu, type MenuEntry } from '../../ui/Menu'
import { useToast } from '../../ui/Toast'
import { useSortable } from '../../ui/useSortable'
import { composing, focusField, navFields } from '../../ui/fieldNav'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import { announce } from '../../ui/announce'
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
  /** Done with this set from the keyboard: the next set, or "Add a set". */
  onLeave: () => void
  /** Just added: its name takes focus. */
  autoFocus?: boolean
  /**
   * On the first set, with two or more songs: whether any song shows its
   * parts, for the "Collapse all songs" / "Expand all songs" switch.
   */
  collapseAll?: boolean
}

const itemName = (item: Item) =>
  item.kind === 'song' ? item.name.trim() || 'Untitled song' : item.label.trim() || 'Cue'

const CUE_OPTIONS = [...CUE_PRESETS, 'Other'].map((c) => ({ value: c, label: c }))

export default function SetBlock({
  checklist,
  set,
  index,
  songParts,
  dispatch,
  onLeave,
  autoFocus,
  collapseAll,
}: Props) {
  const toast = useToast()
  const [added, setAdded] = useState<string | null>(null)
  // The song a double Enter just made, until its name is typed or left.
  const [freshSong, setFreshSong] = useState<string | null>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  // A moved set is moved in the page too, which can drop focus; put it back.
  const refocus = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const el = refocus.current
    if (!el) return
    refocus.current = null
    if (el.isConnected && document.activeElement !== el) el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'nearest' })
  })
  const title = set.title.trim() || 'Untitled set'
  const numbers = songNumbers(set)
  const anyOpen = checklist.sets.some((s) => s.items.some((i) => i.kind === 'song' && !i.collapsed))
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

  function moveSetBy(delta: number) {
    const to = index + delta
    if (to < 0 || to >= checklist.sets.length) {
      announce(`The ${title} set is already ${to < 0 ? 'first' : 'last'}`)
      return
    }
    refocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dispatch({ type: 'moveSet', from: index, to })
    announce(`The ${title} set moved to position ${to + 1} of ${checklist.sets.length}`)
  }

  function removeSet() {
    dispatch({ type: 'removeSet', setId: set.id })
    toast('info', `Removed the ${title} set`, {
      action: { label: 'Undo', onClick: () => dispatch({ type: 'addSet', set, index }) },
    })
  }

  /**
   * Done with song `i` from the keyboard (Enter on an empty block): the next
   * song or cue in the running order, or at the end of the set a new song.
   */
  function leave(i: number) {
    const next = listRef.current?.children[i + 1]
    const field = next ? navFields(next)[0] : undefined
    if (field) return focusField(field, 'end')
    const song = newSong(songParts)
    setFreshSong(song.id)
    add(song)
  }

  /** A first song for an empty set, from Enter in its name. */
  function startSet() {
    const song = newSong(songParts)
    setFreshSong(song.id)
    add(song)
  }

  /** Takes an unnamed song that Enter made back out; 'stay' when focus has already gone elsewhere. */
  function discardSong(i: number, then: 'leave' | 'back' | 'stay') {
    const item = set.items[i]
    if (!item) return
    if (then === 'leave') onLeave()
    else if (then === 'back') {
      // Back to the end of the song before, or to the set's name.
      const prev = listRef.current?.children[i - 1]
      const fields = prev ? navFields(prev) : []
      const field = fields[fields.length - 1] ?? titleRef.current
      if (field) focusField(field, 'end')
    }
    setFreshSong(null)
    // Nothing was typed into it, so no Undo.
    dispatch({ type: 'removeItem', itemId: item.id })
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
        // It mounts afresh in the other set; follow it there, to its options.
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>(`.mdset__item[data-id="${item.id}"] [aria-haspopup="menu"]`)
            ?.focus(),
        )
      },
    }))

  const count =
    songCount === 0 ? 'No songs yet' : songCount === 1 ? '1 song' : `${songCount} songs`

  return (
    <section
      className="mdset"
      aria-label={`${title} set`}
      data-block="set"
      tabIndex={-1}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
        if (isRemoveKey(e)) {
          // Selected: Delete removes the whole set (Undo in the toast).
          e.preventDefault()
          const next =
            afterRemoval(e.currentTarget) ??
            e.currentTarget.closest('[data-nav-scope]')?.querySelector<HTMLElement>('[data-block-nav]')
          if (next) selectBlock(next)
          removeSet()
          return
        }
        // ⌥/Alt+↑/↓ anywhere in the set that isn't a song, cue or part moves the set.
        if (e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        moveSetBy(e.key === 'ArrowUp' ? -1 : 1)
      }}
    >
      <div className="mdset__head">
        <input
          ref={titleRef}
          className="mdset__title"
          data-nav="line"
          data-block-edit
          enterKeyHint="next"
          autoFocus={autoFocus}
          value={set.title}
          placeholder="Set name, e.g. Carols"
          aria-label="Set name"
          size={Math.max(8, set.title.length + 1)}
          onChange={(e) => dispatch({ type: 'updateSet', setId: set.id, title: e.target.value })}
          onKeyDown={(e) => {
            // An empty set: Enter starts its first song. Otherwise the
            // editor's field navigation steps into the set.
            if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return
            if (composing(e) || set.items.length > 0) return
            e.preventDefault()
            startSet()
          }}
        />
        <span className="mdset__count">{count}</span>
        {collapseAll !== undefined && (
          <Button
            size="sm"
            variant="ghost"
            className="mdset__fold"
            leftSection={
              collapseAll ? (
                <IconLayoutList size={16} aria-hidden="true" />
              ) : (
                <IconListDetails size={16} aria-hidden="true" />
              )
            }
            onClick={() => dispatch({ type: 'collapseAll', collapsed: collapseAll })}
          >
            {collapseAll ? 'Collapse all songs' : 'Expand all songs'}
          </Button>
        )}
        <Menu
          label={`Options for the ${title} set`}
          items={[
            {
              label: 'Move set up',
              icon: <IconArrowUp size={16} />,
              disabled: index === 0,
              onSelect: () => moveSetBy(-1),
            },
            {
              label: 'Move set down',
              icon: <IconArrowDown size={16} />,
              disabled: index === checklist.sets.length - 1,
              onSelect: () => moveSetBy(1),
            },
            'separator',
            { label: 'Remove set', icon: <IconTrash size={16} />, danger: true, onSelect: removeSet },
          ]}
        />
      </div>

      {set.items.length > 0 && (
        <ol className="mdset__items" ref={listRef}>
          {set.items.map((item, i) => (
            <li key={item.id} className="mdset__item" data-id={item.id} {...items.itemProps(item.id)}>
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
                  anyOpen={anyOpen}
                  autoFocus={item.id === added}
                  dispatch={dispatch}
                  onDuplicate={() => {
                    const copy = cloneItem(item)
                    dispatch({ type: 'addItem', setId: set.id, item: copy, index: i + 1 })
                  }}
                  onRemove={() => removeItem(item)}
                  onLeave={() => leave(i)}
                  fresh={item.id === freshSong}
                  onDiscard={(then) => discardSong(i, then)}
                  onSettle={() => setFreshSong((f) => (f === item.id ? null : f))}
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
