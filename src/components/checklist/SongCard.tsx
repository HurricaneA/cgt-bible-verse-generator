import { useRef, useState, type Dispatch } from 'react'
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
import { composing, focusField, stepField } from '../../ui/fieldNav'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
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
  /** Done with this song from the keyboard: on to the next item, or a new song. */
  onLeave: () => void
  /**
   * Made by Enter, and the caret hasn't left its empty name. There, Enter takes
   * it back out and steps out of the set; Esc or Backspace take it back out
   * and return to the song before.
   */
  fresh?: boolean
  onDiscard?: (then: 'leave' | 'back') => void
  onSettle?: () => void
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
  onLeave,
  fresh,
  onDiscard,
  onSettle,
}: Props) {
  const toast = useToast()
  const [added, setAdded] = useState<{ id: string; focus: 'type' | 'text' } | null>(null)
  // The block Enter just made, until it's given a type, text or left.
  const [freshPart, setFreshPart] = useState<string | null>(null)
  const nameRef = useRef<HTMLTextAreaElement>(null)
  const partsRef = useRef<HTMLOListElement>(null)
  const name = song.name.trim() || (number ? `song ${number}` : 'this song')
  const collapsed = !!song.collapsed

  const parts = useSortable({
    ids: song.parts.map((p) => p.id),
    onMove: (from, to) => dispatch({ type: 'movePart', songId: song.id, from, to }),
    describe: (id) => PARTS[song.parts.find((p) => p.id === id)?.type ?? 'note'].label,
  })

  /** A new block after `index`, its picker ready for a type. */
  function addBlock(index: number) {
    const part = newPart('note')
    setAdded({ id: part.id, focus: 'type' })
    setFreshPart(part.id)
    dispatch({ type: 'addPart', songId: song.id, part, index })
  }

  /**
   * Enter in a part's text: on to the next part. After the last one, a new
   * block if this one has something in it; otherwise the song is done.
   */
  function enterFrom(index: number, from: HTMLTextAreaElement, empty: boolean) {
    if (index < song.parts.length - 1) stepField(from, 1, 'end')
    else if (!empty) addBlock(index + 1)
    else onLeave()
  }

  /** Takes an untouched new block back out. */
  function discard(index: number, then: 'leave' | 'back') {
    const part = song.parts[index]
    if (!part) return
    if (then === 'leave') onLeave()
    else {
      // Back to where Enter was pressed: the part before, or the song name.
      const prev = partsRef.current?.children[index - 1]?.querySelector('textarea')
      const target = prev ?? nameRef.current
      if (target) focusField(target, 'end')
    }
    setFreshPart(null)
    // Nothing was in it, so no Undo.
    dispatch({ type: 'removePart', songId: song.id, partId: part.id })
  }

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
    <article
      className="song"
      data-collapsed={collapsed || undefined}
      aria-label={song.name.trim() || `Song ${number ?? ''}`.trim()}
      data-block="item"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (!isRemoveKey(e)) return
        // Selected: Delete removes the song (Undo in the toast).
        e.preventDefault()
        const next = afterRemoval(e.currentTarget)
        if (next) selectBlock(next)
        onRemove()
      }}
    >
      <div className="song__head">
        <Handle name={name} {...sortable.handleProps(song.id)} />
        {number !== undefined && (
          <span className="song__num tnum" aria-hidden="true">
            {number}
          </span>
        )}
        {/* A textarea so a long name wraps on a phone instead of being cut
            off; pasted line breaks are kept out. Enter goes on to the first
            part, and makes one when there are none (the editor's field
            navigation takes Enter otherwise). */}
        <AutoTextarea
          ref={nameRef}
          className="song__name"
          data-nav="line"
          data-block-edit
          value={song.name}
          placeholder={fresh ? 'Song name, or press Enter again to finish the set' : 'Song name'}
          aria-label={number ? `Song ${number} name` : 'Song name'}
          autoFocus={autoFocus}
          enterKeyHint="next"
          // Fresh only while the caret is still in the new, empty name.
          onBlur={() => fresh && onSettle?.()}
          onKeyDown={(e) => {
            if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || composing(e)) return
            if (fresh && e.currentTarget.value === '') {
              if (e.key === 'Enter' || e.key === 'Escape' || (e.key === 'Backspace' && !e.repeat)) {
                e.preventDefault()
                if (!e.repeat) onDiscard?.(e.key === 'Enter' ? 'leave' : 'back')
                return
              }
            }
            if (e.key !== 'Enter' || collapsed || song.parts.length > 0) return
            e.preventDefault()
            addBlock(0)
          }}
          onChange={(e) => {
            if (fresh) onSettle?.()
            dispatch({
              type: 'updateSong',
              songId: song.id,
              patch: { name: e.target.value.replace(/\s*\n\s*/g, ' ') },
            })
          }}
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
            <ol className="parts" aria-label={`Parts of ${name}`} ref={partsRef}>
              {song.parts.map((p, i) => (
                <PartRow
                  key={p.id}
                  part={p}
                  index={i}
                  count={song.parts.length}
                  sortable={parts}
                  autoFocus={p.id === added?.id ? added.focus : undefined}
                  fresh={p.id === freshPart}
                  placeholder={
                    p.type === 'transition' && transitionHint ? `e.g. ${transitionHint}` : undefined
                  }
                  onChange={(patch) => {
                    if (p.id === freshPart) setFreshPart(null)
                    dispatch({ type: 'updatePart', songId: song.id, partId: p.id, patch })
                  }}
                  onRemove={() => removePart(p.id)}
                  onEnter={(from, empty) => enterFrom(i, from, empty)}
                  onDiscard={(then) => discard(i, then)}
                  onSettle={() => setFreshPart((f) => (f === p.id ? null : f))}
                />
              ))}
            </ol>
          )}
          <AddTray
            label="Add part"
            groups={PART_GROUPS}
            onPick={(type) => {
              const part = newPart(type)
              setAdded({ id: part.id, focus: 'text' })
              dispatch({ type: 'addPart', songId: song.id, part })
            }}
          />
        </div>
      )}
    </article>
  )
}
