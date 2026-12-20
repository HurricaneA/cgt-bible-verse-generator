import { useRef, useState, type Dispatch } from 'react'
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconCopy,
  IconFileImport,
  IconFileOff,
  IconLayoutList,
  IconListDetails,
  IconMusic,
  IconTrash,
} from '@tabler/icons-react'
import { Combobox, type Option } from '../../ui/Combobox'
import { Button, IconButton } from '../../ui/Button'
import { AutoTextarea } from '../../ui/controls'
import { Menu, type MenuEntry } from '../../ui/Menu'
import { useToast } from '../../ui/Toast'
import { useSortable } from '../../ui/useSortable'
import { composing, focusField, stepField } from '../../ui/fieldNav'
import { afterRemoval, isRemoveKey, selectBlock } from '../../ui/blockNav'
import Handle from './Handle'
import PartRow, { SECTION_PICK } from './PartRow'
import SectionRow from './SectionRow'
import AddTray, { type TrayGroup } from './AddTray'
import { useSheetLink } from './sheetContext'
import {
  ChordsheetImportError,
  IMPORT_ERRORS,
  PDF_ACCEPT,
  importChordsheet,
  isPdf,
} from '../../lib/chordsheet-import'
import {
  CUE_KINDS,
  introChords,
  isAdded,
  newSection,
  repeatableNames,
  sectionLabel,
  sectionTitle,
  sheetFromImport,
} from '../../lib/chordsheet'
import {
  KEYS,
  KEY_ALIASES,
  PARTS,
  PART_ORDER,
  newPart,
  type Action,
  type PartType,
  type Song,
} from '../../lib/checklist'

// "d#" finds Eb: the key by its other name, kept as the list spells it.
const KEY_CHOICES: Option[] = KEYS.map((k) => ({ value: k, label: k, aliases: KEY_ALIASES[k] }))
const KEY_OPTIONS: Option[] = [{ value: '', label: 'Not set' }, ...KEY_CHOICES]

/**
 * A song with a chord sheet: its intro, verses, chorus and so on are the
 * sheet's sections, so parts are for the rest.
 */
const SHEET_PART_TYPES = PART_ORDER.filter((t) => t === 'ending' || PARTS[t].group === 'cue')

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
  /** Some song in the checklist shows its parts: the menu offers to collapse them all. */
  anyOpen: boolean
  autoFocus?: boolean
  dispatch: Dispatch<Action>
  onDuplicate: () => void
  onRemove: () => void
  /** Done with this song from the keyboard: on to the next item, or a new song. */
  onLeave: () => void
  /**
   * Made by Enter, and the caret hasn't left its empty name. There, Enter takes
   * it back out and steps out of the set; Esc or Backspace take it back out
   * and return to the song before. Left with nothing in it, it goes too
   * ('stay': focus is already elsewhere).
   */
  fresh?: boolean
  onDiscard?: (then: 'leave' | 'back' | 'stay') => void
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
  anyOpen,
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
  const sheetLink = useSheetLink()
  const [added, setAdded] = useState<{ id: string; focus: 'type' | 'text' } | null>(null)
  const [addedSection, setAddedSection] = useState<{ id: string; focus: 'type' | 'text' } | null>(null)
  // The PDF being read for this song, while it is.
  const [reading, setReading] = useState<string | null>(null)
  const [dropping, setDropping] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const sectionsRef = useRef<HTMLOListElement>(null)
  // The song as it is now, for Undo after an await.
  const latest = useRef(song)
  latest.current = song
  // The block Enter just made, until it's given a type, text or left.
  const [freshPart, setFreshPart] = useState<string | null>(null)
  const nameRef = useRef<HTMLTextAreaElement>(null)
  const partsRef = useRef<HTMLOListElement>(null)
  const name = song.name.trim() || (number ? `song ${number}` : 'this song')
  const collapsed = !!song.collapsed
  const sheet = song.sheet
  const sections = sheet?.sections ?? []
  const intro = sheet ? introChords(sheet) : []
  // The section being worked on, when it's one of this song's.
  const active = sheetLink.active?.songId === song.id ? sheetLink.active : null
  // Made by Enter: until it has a name, a key, a part or a sheet, leaving the card takes it back out.
  const bornFresh = useRef(!!fresh)
  if (song.name.trim() || song.key || song.parts.length > 0 || sheet) bornFresh.current = false

  // On a song with a chord sheet, one vocabulary for adding: a section sung
  // again or a cue goes into the sheet's order; the rest are parts.
  const again = sheet ? repeatableNames(sheet) : []
  // "Note" is the part: it can be a Remember. A note between sections is a section row's own.
  const cues = CUE_KINDS.filter((k) => k !== 'Note' && !again.some((n) => n.toLowerCase() === k.toLowerCase()))
  const sheetTray: TrayGroup<string>[] = [
    { title: 'Sing again', options: again.map((n) => ({ value: SECTION_PICK + n, label: sectionLabel(n) })) },
    { title: 'Cues', options: cues.map((k) => ({ value: SECTION_PICK + k, label: k })) },
    {
      title: 'Also note',
      options: SHEET_PART_TYPES.map((t) => ({ value: t, label: PARTS[t].longLabel ?? PARTS[t].label })),
    },
  ].filter((g) => g.options.length > 0)
  const freshOptions: Option[] | undefined = sheet
    ? [
        ...again.map((n) => ({ value: SECTION_PICK + n, label: `${sectionLabel(n)} again`, sub: 'Sing again' })),
        ...cues.map((k) => ({ value: SECTION_PICK + k, label: k, sub: 'Cue' })),
        ...SHEET_PART_TYPES.map((t) => ({ value: t, label: PARTS[t].label, keywords: PARTS[t].longLabel })),
      ]
    : undefined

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

  /**
   * Enter in a section's note: on to the next section, then the parts. After
   * the last of everything, a new block if this note has something in it.
   */
  function enterFromSection(index: number, from: HTMLTextAreaElement, empty: boolean) {
    if (index < sections.length - 1 || song.parts.length > 0) stepField(from, 1, 'end')
    else if (!empty) addBlock(0)
    else onLeave()
  }

  /** A repeat or cue after section `index` (or at the end): named, or fresh with its picker ready. */
  function addSection(index: number, name = '') {
    const section = newSection(name)
    setAddedSection({ id: section.id, focus: name ? 'text' : 'type' })
    dispatch({ type: 'addSection', songId: song.id, section, index })
  }

  /** A fresh block named as a section sung again or a cue: it becomes that, after the sheet's sections. */
  function freshToSection(partId: string, name: string) {
    setFreshPart(null)
    // Nothing was in it, so no Undo.
    dispatch({ type: 'removePart', songId: song.id, partId })
    addSection(sections.length, name)
  }

  /** A part from the Add tray, its note ready. */
  function addPart(type: PartType) {
    const part = newPart(type)
    setAdded({ id: part.id, focus: 'text' })
    dispatch({ type: 'addPart', songId: song.id, part })
  }

  function removeSection(sectionId: string) {
    const index = sections.findIndex((x) => x.id === sectionId)
    const section = sections[index]
    if (!section || !isAdded(section)) return
    const title = section.name.trim() ? sectionTitle(sections, index) : ''
    dispatch({ type: 'removeSection', songId: song.id, sectionId })
    // An untouched one was never anything: no Undo.
    if (!title && !section.note.trim()) return
    toast('info', `Removed ${title || 'a section'} from ${name}`, {
      action: { label: 'Undo', onClick: () => dispatch({ type: 'addSection', songId: song.id, section, index }) },
    })
  }

  /** An added section left untouched: out again, back to the note before it if asked. */
  function discardSection(index: number, then: 'back' | 'stay') {
    const section = sections[index]
    if (!section) return
    if (then === 'back') {
      const prev = sectionsRef.current?.children[index - 1]?.querySelector('textarea')
      if (prev) focusField(prev, 'end')
    }
    dispatch({ type: 'removeSection', songId: song.id, sectionId: section.id })
  }

  /** Takes an untouched new block back out. */
  function discard(index: number, then: 'leave' | 'back') {
    const part = song.parts[index]
    if (!part) return
    if (then === 'leave') onLeave()
    else {
      // Back to where Enter was pressed: the part before, the last section, or the song name.
      const prev =
        partsRef.current?.children[index - 1]?.querySelector('textarea') ??
        sectionsRef.current?.lastElementChild?.querySelector('textarea')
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

  /** Reads a chordsheet PDF on this device and gives it to the song. */
  async function importSheet(file: File) {
    if (!isPdf(file)) {
      toast('error', IMPORT_ERRORS['not-pdf'])
      return
    }
    setReading(file.name)
    try {
      const imported = await importChordsheet(file)
      const before = latest.current
      const replacing = !!before.sheet
      dispatch({
        type: 'attachSheet',
        songId: song.id,
        sheet: sheetFromImport(imported, file.name),
        title: imported.title,
        key: imported.key,
      })
      const shown = before.name.trim() || imported.title
      toast(
        'success',
        replacing
          ? `Replaced the chord sheet for ${shown} and kept your notes.`
          : before.key || imported.key
            ? `Added the chord sheet for ${shown}.`
            : `Added the chord sheet for ${shown}; choose the key its chords are in.`,
        { action: { label: 'Undo', onClick: () => dispatch({ type: 'restoreSong', song: before }) } },
      )
      // Beside the form, show what came in. On a phone, the card's sheet button gets there.
      if (sheetLink.wide) sheetLink.open(song.id)
    } catch (e) {
      toast('error', IMPORT_ERRORS[e instanceof ChordsheetImportError ? e.reason : 'unreadable'])
    } finally {
      setReading(null)
    }
  }

  function removeSheet() {
    const before = latest.current
    dispatch({ type: 'detachSheet', songId: song.id })
    toast('info', `Removed the chord sheet from ${name} and kept its notes as parts.`, {
      action: { label: 'Undo', onClick: () => dispatch({ type: 'restoreSong', song: before }) },
    })
  }

  const sheetItems: MenuEntry[] = sheet
    ? [
        {
          label: 'Show chord sheet',
          icon: <IconMusic size={16} />,
          onSelect: () => sheetLink.open(song.id),
        },
        {
          label: 'Replace chord sheet…',
          icon: <IconFileImport size={16} />,
          onSelect: () => fileRef.current?.click(),
        },
        { label: 'Remove chord sheet', icon: <IconFileOff size={16} />, onSelect: removeSheet },
      ]
    : [
        {
          label: 'Import chord sheet…',
          icon: <IconFileImport size={16} />,
          onSelect: () => fileRef.current?.click(),
        },
      ]

  return (
    <article
      className="song"
      data-collapsed={collapsed || undefined}
      data-song-id={song.id}
      data-dropping={dropping || undefined}
      aria-label={song.name.trim() || `Song ${number ?? ''}`.trim()}
      aria-busy={!!reading || undefined}
      data-block="item"
      tabIndex={-1}
      // A chordsheet PDF dropped on the card becomes its sheet.
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setDropping(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false)
      }}
      // Working on anything here but a section: no section is marked, on the card or in the Markdown.
      onFocus={(e) => {
        if (!(e.target as Element).closest('.part--section')) sheetLink.clear()
      }}
      onBlur={(e) => {
        // A song Enter made and nothing was put in: gone once the caret leaves
        // it. Not while the window is away (a file picker, another app).
        if (!bornFresh.current || reading || !document.hasFocus()) return
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        onDiscard?.('stay')
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDropping(false)
        const file = Array.from(e.dataTransfer.files).find(isPdf) ?? e.dataTransfer.files[0]
        if (file) importSheet(file)
      }}
      onKeyDown={(e) => {
        // Selected: ← collapses the song and → expands it, as in a tree; with ⇧, every song.
        if (
          e.target === e.currentTarget &&
          (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
          !(e.altKey || e.ctrlKey || e.metaKey)
        ) {
          e.preventDefault()
          const fold = e.key === 'ArrowLeft'
          if (e.shiftKey) dispatch({ type: 'collapseAll', collapsed: fold })
          else if (fold !== collapsed) dispatch({ type: 'updateSong', songId: song.id, patch: { collapsed: fold } })
          // The page above may have shrunk: keep the selected song in view.
          const card = e.currentTarget
          requestAnimationFrame(() => card.scrollIntoView({ block: 'nearest' }))
          return
        }
        if (!isRemoveKey(e)) return
        // Selected: Delete removes the song (Undo in the toast).
        e.preventDefault()
        const next = afterRemoval(e.currentTarget)
        if (next) selectBlock(next)
        onRemove()
      }}
    >
      <div className="song__head">
        {/* The margin: the song's number, reversed while you're in the song. */}
        <div className="song__margin">
          <Handle name={name} {...sortable.handleProps(song.id)} />
          {number !== undefined && (
            <span className="song__num tnum" aria-hidden="true">
              {number}
            </span>
          )}
        </div>
        <div className="song__line">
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
              // With parts or a sheet's sections, the editor's navigation goes on to them.
              if (e.key !== 'Enter' || collapsed || song.parts.length > 0 || sections.length > 0) return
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
          <input
            ref={fileRef}
            type="file"
            hidden
            accept={PDF_ACCEPT}
            onChange={(e) => {
              const f = e.target.files?.[0]
              // Cleared so picking the same file again still fires a change.
              e.target.value = ''
              if (f) importSheet(f)
            }}
          />
          {/* The chord sheet comes before the key: importing one can set the key. */}
          <div className="song__meta">
            <Button
              size="sm"
              variant={sheet ? 'secondary' : 'ghost'}
              className="song__sheetbtn"
              data-has-sheet={sheet ? '' : undefined}
              loading={!!reading}
              leftSection={
                sheet ? <IconMusic size={16} aria-hidden="true" /> : <IconFileImport size={16} aria-hidden="true" />
              }
              aria-label={
                reading
                  ? `Reading the chord sheet for ${name}`
                  : sheet
                    ? `Show the chord sheet of ${name}`
                    : `Import a chord sheet for ${name}`
              }
              title={sheet ? 'Show the chord sheet' : 'Import a chordsheet PDF, or drop one on the song'}
              onClick={() => (sheet ? sheetLink.open(song.id) : fileRef.current?.click())}
            >
              {reading ? 'Reading…' : sheet ? 'Sheet' : 'Import sheet'}
            </Button>
            <div className="song__key" data-empty={song.key ? undefined : ''}>
              {/* The picker's own label is "Key of <song>"; this is the word on the page. */}
              <span className="song__key-word" aria-hidden="true">
                Key
              </span>
              <Combobox
                label={sheet ? `Key of ${name}, transposes its chord sheet` : `Key of ${name}`}
                hideLabel
                placeholder="Key"
                searchable
                preferPrefix
                commitOnTab
                commitOnBlur
                value={song.key || null}
                // A chord sheet's chords are in some key: it can't be unset.
                options={sheet ? KEY_CHOICES : KEY_OPTIONS}
                onChange={(key) => {
                  const before = latest.current
                  if (key === before.key) return
                  dispatch({ type: 'updateSong', songId: song.id, patch: { key } })
                  if (!before.sheet || !key) return
                  // Undo puts the key back, which moves the chords back too; later edits stay.
                  const undo = (to: string) => ({
                    action: { label: 'Undo', onClick: () => dispatch({ type: 'updateSong', songId: song.id, patch: { key: to } }) },
                  })
                  if (!before.key) {
                    // No key to move from: this says what key the chords are already in.
                    toast('info', `Marked ${name} as in ${key}. Changing the key again moves the chords.`, undo(''))
                  } else {
                    toast('info', `Moved the chords of ${name} from ${before.key} to ${key}.`, undo(before.key))
                  }
                }}
              />
            </div>
          </div>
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
        </div>
        <div className="song__tools">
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
              ...sheetItems,
              'separator',
              {
                label: anyOpen ? 'Collapse all songs' : 'Expand all songs',
                icon: anyOpen ? <IconLayoutList size={16} /> : <IconListDetails size={16} />,
                onSelect: () => dispatch({ type: 'collapseAll', collapsed: anyOpen }),
              },
              'separator',
              { label: 'Remove song', icon: <IconTrash size={16} />, danger: true, onSelect: onRemove },
            ]}
          />
        </div>
      </div>

      {reading && (
        <p className="song__reading" role="status">
          <span className="spinner" aria-hidden="true" />
          Reading {reading}…
        </p>
      )}

      {collapsed ? (
        <p className="song__summary">
          {/* The key leads the summary (on a phone the picker hides while collapsed). */}
          {song.key && <span className="song__summary-key">Key {song.key} · </span>}
          {sheet && 'Chord sheet · '}
          {[
            ...sections.flatMap((s, i) => (s.note.trim() ? [sectionTitle(sections, i)] : [])),
            ...song.parts.map((p) => PARTS[p.type].label),
          ].join(' · ') || (sheet ? 'No notes yet' : 'No parts yet')}
        </p>
      ) : (
        <div className="song__body">
          {sheet && sections.length > 0 && (
            <ol className="parts parts--sheet" aria-label={`Chord sheet sections of ${name}`} ref={sectionsRef}>
              {sections.map((sec, i) => (
                <SectionRow
                  key={sec.id}
                  sheet={sheet}
                  index={i}
                  first={i === 0}
                  chords={
                    i === sections.findIndex((x) => !isAdded(x) && /^intro/i.test(x.name.trim())) ? intro : undefined
                  }
                  active={active?.sectionId === sec.id}
                  reveal={active?.sectionId === sec.id && active.from === 'md' ? active.nonce : undefined}
                  autoFocus={sec.id === addedSection?.id ? addedSection.focus : undefined}
                  onChange={(note) => {
                    dispatch({ type: 'updateSection', songId: song.id, sectionId: sec.id, note })
                    // Written in before it was given a name: it's a note between sections.
                    if (isAdded(sec) && !sec.name.trim())
                      dispatch({ type: 'setSectionKind', songId: song.id, sectionId: sec.id, kind: 'Note' })
                  }}
                  onKind={(kind) => dispatch({ type: 'setSectionKind', songId: song.id, sectionId: sec.id, kind })}
                  onEnter={(from, empty) => enterFromSection(i, from, empty)}
                  onActivate={() => sheetLink.setActive(song.id, sec.id, 'card')}
                  onAddAfter={() => addSection(i + 1)}
                  onMove={(by) => dispatch({ type: 'moveSection', songId: song.id, sectionId: sec.id, to: i + by })}
                  onRemove={() => removeSection(sec.id)}
                  onDiscard={(then) => discardSection(i, then)}
                />
              ))}
            </ol>
          )}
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
                  freshOptions={freshOptions}
                  onSection={(sectionName) => freshToSection(p.id, sectionName)}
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
          {/* One tray: on a song with a chord sheet, sections and parts alike. */}
          {sheet ? (
            <AddTray
              label="Add"
              groups={sheetTray}
              onPick={(value) =>
                value.startsWith(SECTION_PICK)
                  ? addSection(sections.length, value.slice(SECTION_PICK.length))
                  : addPart(value as PartType)
              }
            />
          ) : (
            <AddTray label="Add part" groups={PART_GROUPS} onPick={addPart} />
          )}
        </div>
      )}
    </article>
  )
}
