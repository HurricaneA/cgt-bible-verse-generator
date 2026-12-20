import { useId, useState } from 'react'
import {
  IconArrowDown,
  IconArrowUp,
  IconFileMusic,
  IconFolderOpen,
  IconPlus,
  IconX,
} from '@tabler/icons-react'
import { Button, IconButton } from '../../ui/Button'
import { FileDrop, Segmented, Stepper, ToggleChip } from '../../ui/controls'
import {
  ChordsheetImportError,
  IMPORT_ERRORS,
  PDF_ACCEPT,
  importChordsheet,
  isPdf,
  type ImportedSheet,
} from '../../lib/chordsheet-import'
import type { PickedSheet } from '../../lib/chordsheet'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import {
  MOMENTS,
  PARTS,
  PART_ORDER,
  nextSunday,
  uid,
  type PartType,
  type SkeletonTemplate,
} from '../../lib/checklist'

interface Props {
  template: SkeletonTemplate
  /** A checklist already exists, so this can be backed out of. */
  canCancel: boolean
  /** `sheets`: chordsheet PDFs read for this week's songs, in the order picked. */
  onCreate: (template: SkeletonTemplate, meta: { date: string; title: string }, sheets: PickedSheet[]) => void
  onCancel: () => void
  /** Open a checklist saved earlier, instead of building one. */
  onOpen: () => void
  opening: boolean
}

function toggle<T>(list: T[], value: T, on: boolean, order: T[]): T[] {
  const set = new Set(list)
  if (on) set.add(value)
  else set.delete(value)
  return order.filter((v) => set.has(v))
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

/** A chordsheet PDF picked at setup, read as soon as it's picked. */
interface Picked {
  id: string
  name: string
  state: 'reading' | 'ready' | 'failed'
  imported?: ImportedSheet
  error?: string
}

/**
 * The empty state, and what "New checklist" opens. Songs change every week,
 * so this only asks for the *shape* of the service, and remembers it: next
 * week the form is already filled in and it's one tap.
 */
export default function SkeletonSetup({
  template,
  canCancel,
  onCreate,
  onCancel,
  onOpen,
  opening,
}: Props) {
  const [draft, setDraft] = useState<SkeletonTemplate>(template)
  const [date, setDate] = useState(nextSunday)
  const [title, setTitle] = useState('')
  const [sheets, setSheets] = useState<Picked[]>([])
  const [skipped, setSkipped] = useState(0)
  const ids = { date: useId(), title: useId(), church: useId(), heading: useId() }

  const reading = sheets.filter((x) => x.state === 'reading').length
  const ready = sheets.filter((x) => x.state === 'ready')
  const updateSheet = (id: string, p: Partial<Picked>) =>
    setSheets((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x)))

  /** Each PDF is read on this device as soon as it's picked, so Create is quick. */
  function pickSheets(files: File[]) {
    const pdfs = files.filter(isPdf)
    setSkipped(files.length - pdfs.length)
    const added = pdfs.map((f) => ({ id: uid(), name: f.name, state: 'reading' as const, file: f }))
    setSheets((list) => [...list, ...added.map(({ file: _file, ...rest }) => rest)])
    for (const { id, file } of added) {
      importChordsheet(file).then(
        (imported) => updateSheet(id, { state: 'ready', imported }),
        (e) =>
          updateSheet(id, {
            state: 'failed',
            error: IMPORT_ERRORS[e instanceof ChordsheetImportError ? e.reason : 'unreadable'],
          }),
      )
    }
  }

  const moveSheet = (i: number, to: number) =>
    setSheets((list) => {
      const next = list.slice()
      const [x] = next.splice(i, 1)
      next.splice(to, 0, x)
      return next
    })

  const patch = (p: Partial<SkeletonTemplate>) => setDraft((d) => ({ ...d, ...p }))
  const setSet = (id: string, p: Partial<SkeletonTemplate['sets'][number]>) =>
    patch({ sets: draft.sets.map((s) => (s.id === id ? { ...s, ...p } : s)) })
  const moveSet = (i: number, to: number) => {
    const sets = draft.sets.slice()
    const [s] = sets.splice(i, 1)
    sets.splice(to, 0, s)
    patch({ sets })
  }

  const blank = draft.start === 'blank'
  const songs = draft.sets.reduce((n, s) => n + s.songs, 0)
  const summary = [
    ...(blank
      ? [ready.length > 1 ? plural(ready.length, 'song') : '1 song to start']
      : [
          plural(songs, 'song') + (draft.sets.length > 1 ? ` in ${draft.sets.length} sets` : ''),
          draft.commitmentSongs ? plural(draft.commitmentSongs, 'commitment song') : '',
          draft.moments.length ? plural(draft.moments.length, 'service moment') : '',
        ]),
    ready.length ? plural(ready.length, 'chord sheet') : '',
  ]
    .filter(Boolean)
    .join(', ')

  const create = () =>
    onCreate(
      { ...draft, church: draft.church.trim() },
      { date, title },
      ready.map((x) => ({ imported: x.imported!, source: x.name })),
    )
  const createButton = (
    <Button variant="primary" loading={reading > 0} onClick={create}>
      {reading > 0 ? `Reading ${plural(reading, 'sheet')}…` : 'Create checklist'}
    </Button>
  )
  // The usual shape, a pile of sheets, or any phone runs past a screen: Create waits at the top too.
  const narrow = useMediaQuery('(max-width: 40rem)')
  const long = narrow || !blank || sheets.length > 2

  return (
    <section className="mdsetup" aria-labelledby={ids.heading}>
      <div className="mdsetup__intro">
        <div className="mdsetup__top">
          <h2 id={ids.heading} className="mdsetup__heading">
            Set up the checklist
          </h2>
          {long && <div className="mdsetup__create-top">{createButton}</div>}
        </div>
        <p className="mdsetup__lede">
          Start blank and add as you go, or from the usual shape of Sunday’s service. You can still
          add, move or remove anything afterwards. Add only what the band needs to know.
        </p>
        <div className="mdsetup__open">
          <Button
            variant="secondary"
            loading={opening}
            leftSection={<IconFolderOpen size={18} aria-hidden="true" />}
            onClick={onOpen}
          >
            Open a saved checklist
          </Button>
          <span className="mdsetup__open-hint">A .md file, or a PDF or image saved from here</span>
        </div>
      </div>

      <fieldset className="mdsetup__group">
        <legend className="mdsetup__legend">Start with</legend>
        <Segmented<SkeletonTemplate['start']>
          label="Start with"
          value={draft.start}
          onChange={(start) => patch({ start })}
          options={[
            { value: 'blank', label: 'Blank' },
            { value: 'shape', label: 'The usual shape' },
          ]}
        />
        <p className="mdsetup__hint mdsetup__hint--after">
          {!blank
            ? 'Your sets, songs and blocks, laid out ready to fill in. Remembered for next week.'
            : ready.length > 1
              ? 'A song for each chord sheet below. Press Enter in a song to add its parts as you go.'
              : 'One song. Type its name, then press Enter to add its parts as you go.'}
        </p>
      </fieldset>

      <div className="mdsetup__meta">
        <div className="field">
          <label className="field__label" htmlFor={ids.date}>
            Sunday
          </label>
          <input
            id={ids.date}
            className="input"
            type="date"
            min="2000-01-01"
            max="2099-12-31"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor={ids.title}>
            Occasion <span className="field__optional">optional</span>
          </label>
          <input
            id={ids.title}
            className="input"
            value={title}
            placeholder="e.g. Christmas Sunday"
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="field mdsetup__wide">
          <label className="field__label" htmlFor={ids.church}>
            Church or team name <span className="field__optional">optional</span>
          </label>
          <input
            id={ids.church}
            className="input"
            value={draft.church}
            placeholder="Printed at the top of the sheet"
            onChange={(e) => patch({ church: e.target.value })}
          />
        </div>
      </div>

      {!blank && (
        <>
          <fieldset className="mdsetup__group">
            <legend className="mdsetup__legend">Song sets</legend>
            <p className="mdsetup__hint">
              In service order. Add a set for anything sung apart from the main worship, like carols.
            </p>
            <ul className="setrows">
              {draft.sets.map((s, i) => (
                <li key={s.id} className="setrow">
                  <input
                    className="input setrow__title"
                    value={s.title}
                    placeholder="Set name"
                    aria-label={`Set ${i + 1} name`}
                    onChange={(e) => setSet(s.id, { title: e.target.value })}
                  />
                  <Stepper
                    label={`Songs in ${s.title.trim() || `set ${i + 1}`}`}
                    hideLabel
                    value={s.songs}
                    max={15}
                    onChange={(songs) => setSet(s.id, { songs })}
                  />
                  <div className="setrow__tools">
                    <IconButton
                      label={`Move ${s.title.trim() || `set ${i + 1}`} up`}
                      disabled={i === 0}
                      onClick={() => moveSet(i, i - 1)}
                    >
                      <IconArrowUp size={16} />
                    </IconButton>
                    <IconButton
                      label={`Move ${s.title.trim() || `set ${i + 1}`} down`}
                      disabled={i === draft.sets.length - 1}
                      onClick={() => moveSet(i, i + 1)}
                    >
                      <IconArrowDown size={16} />
                    </IconButton>
                    <IconButton
                      label={`Remove ${s.title.trim() || `set ${i + 1}`}`}
                      disabled={draft.sets.length === 1}
                      onClick={() => patch({ sets: draft.sets.filter((x) => x.id !== s.id) })}
                    >
                      <IconX size={16} />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
            <Button
              size="sm"
              variant="ghost"
              className="addbtn"
              leftSection={<IconPlus size={16} aria-hidden="true" />}
              onClick={() => patch({ sets: [...draft.sets, { id: uid(), title: '', songs: 3 }] })}
            >
              Add a set
            </Button>
          </fieldset>

          <fieldset className="mdsetup__group">
            <legend className="mdsetup__legend">Commitment</legend>
            <Stepper
              label="Commitment songs"
              value={draft.commitmentSongs}
              max={5}
              onChange={(commitmentSongs) => patch({ commitmentSongs })}
            />
          </fieldset>

          <fieldset className="mdsetup__group">
            <legend className="mdsetup__legend">Each song starts with</legend>
            <p className="mdsetup__hint">Blocks you fill in most weeks. Anything else is one tap away.</p>
            <div className="chips">
              {PART_ORDER.map((t) => (
                <ToggleChip
                  key={t}
                  pressed={draft.songParts.includes(t)}
                  onChange={(on) => patch({ songParts: toggle<PartType>(draft.songParts, t, on, PART_ORDER) })}
                >
                  {PARTS[t].longLabel ?? PARTS[t].label}
                </ToggleChip>
              ))}
            </div>
          </fieldset>

          {draft.commitmentSongs > 0 && (
            <fieldset className="mdsetup__group">
              <legend className="mdsetup__legend">Commitment songs start with</legend>
              <div className="chips">
                {PART_ORDER.map((t) => (
                  <ToggleChip
                    key={t}
                    pressed={draft.commitmentParts.includes(t)}
                    onChange={(on) =>
                      patch({ commitmentParts: toggle<PartType>(draft.commitmentParts, t, on, PART_ORDER) })
                    }
                  >
                    {PARTS[t].longLabel ?? PARTS[t].label}
                  </ToggleChip>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="mdsetup__group">
            <legend className="mdsetup__legend">Service moments</legend>
            <p className="mdsetup__hint">
              Announcement and Mingle time follow the worship songs. The Closer comes last.
            </p>
            <div className="chips">
              {MOMENTS.map((m) => (
                <ToggleChip
                  key={m}
                  pressed={draft.moments.includes(m)}
                  onChange={(on) => patch({ moments: toggle(draft.moments, m, on, MOMENTS) })}
                >
                  {m}
                </ToggleChip>
              ))}
            </div>
          </fieldset>

        </>
      )}

      <fieldset className="mdsetup__group">
        <legend className="mdsetup__legend">
          Chord sheets <span className="field__optional">optional</span>
        </legend>
        <p className="mdsetup__hint">
          This week’s chordsheet PDFs, in the order they’re sung: the first goes to song 1, the next
          to song 2. They’re read on this device, never uploaded. You can add one to any song later
          too.
        </p>
        {sheets.length > 0 && (
          <ol className="sheetrows" aria-label="Chord sheets, in song order">
            {sheets.map((x, i) => {
              const name = x.imported?.title ?? x.name.replace(/\.pdf$/i, '')
              return (
                <li key={x.id} className="sheetrow" data-state={x.state}>
                  <span className="sheetrow__num tnum" aria-label={`Song ${i + 1}`}>
                    {i + 1}
                  </span>
                  <div className="sheetrow__main">
                    <span className="sheetrow__title">{name}</span>
                    <span className="sheetrow__meta" role={x.state === 'failed' ? 'alert' : undefined}>
                      {x.state === 'reading' && (
                        <>
                          <span className="spinner" aria-hidden="true" /> Reading…
                        </>
                      )}
                      {x.state === 'ready' &&
                        [
                          x.imported?.key ? `Key ${x.imported.key}` : 'No key found',
                          plural(x.imported?.sections.length ?? 0, 'section'),
                          x.imported?.review ? 'some letters need a look' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      {x.state === 'failed' && x.error}
                    </span>
                  </div>
                  <div className="setrow__tools">
                    <IconButton label={`Move ${name} up`} disabled={i === 0} onClick={() => moveSheet(i, i - 1)}>
                      <IconArrowUp size={16} />
                    </IconButton>
                    <IconButton
                      label={`Move ${name} down`}
                      disabled={i === sheets.length - 1}
                      onClick={() => moveSheet(i, i + 1)}
                    >
                      <IconArrowDown size={16} />
                    </IconButton>
                    <IconButton
                      label={`Remove ${name}`}
                      onClick={() => setSheets((list) => list.filter((y) => y.id !== x.id))}
                    >
                      <IconX size={16} />
                    </IconButton>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
        <div className="mdsetup__drop">
          <FileDrop
            label={sheets.length ? 'Add more chord sheets' : 'Choose or drop chordsheet PDFs'}
            hint="PDFs saved from Word, one per song"
            accept={PDF_ACCEPT}
            icon={<IconFileMusic size={22} aria-hidden="true" />}
            onPickFiles={pickSheets}
          />
        </div>
        {skipped > 0 && (
          <p className="mdsetup__hint" role="status">
            {plural(skipped, 'file')} {skipped === 1 ? 'wasn’t a PDF and was' : 'weren’t PDFs and were'}{' '}
            left out.
          </p>
        )}
      </fieldset>

      <div className="mdsetup__actions">
        {createButton}
        {canCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Keep the current one
          </Button>
        )}
        <p className="mdsetup__summary" aria-live="polite">
          {summary}.
        </p>
      </div>
    </section>
  )
}
