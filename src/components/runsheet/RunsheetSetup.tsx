import { useId, useMemo, useRef, useState } from 'react'
import { IconFolderOpen } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Checkbox, Segmented } from '../../ui/controls'
import { useToast } from '../../ui/Toast'
import { loadChecklist } from '../../hooks/useChecklist'
import { openErrors } from '../../hooks/useDocFile'
import { nextSunday, type Checklist } from '../../lib/checklist'
import { checklistCodec } from '../../lib/checklist-file'
import { DOC_OPEN_ACCEPT, DocFileError, openDocFile } from '../../lib/doc-file'
import {
  buildBlank,
  buildUsual,
  copyRunsheet,
  isItem,
  runsheetReducer,
  songRows,
  songsFromChecklist,
  type Runsheet,
  type RunsheetTemplate,
} from '../../lib/runsheet'
import type { DraftInfo } from '../../lib/runsheet-drafts'
import { runsheetCodec } from '../../lib/runsheet-file'
import { computeTimes, formatRange, formatTime, parseTime } from '../../lib/runsheet-time'
import { FieldError, TIME_ERROR, TimeCombo, servicesHint } from './fields'
import { dayMonth, plural, shortDate } from './words'

type Start = 'blank' | 'usual' | 'copy'

interface Props {
  template: RunsheetTemplate
  /** The runsheet open now, if any: it can be copied, or kept. */
  current: Runsheet | null
  drafts: DraftInfo[]
  onCreate: (rs: Runsheet, church: string) => void
  onCancel: () => void
  /** Open a runsheet saved earlier, instead of building one. */
  onOpen: () => void
  opening: boolean
  onOpenDraft: (id: string) => void
}

/** "On this device": the drafts grouped by Sunday, newest Sunday first. */
function byDate(drafts: DraftInfo[]) {
  const groups = new Map<string, DraftInfo[]>()
  for (const d of [...drafts].sort((a, b) => b.date.localeCompare(a.date) || a.service - b.service)) {
    groups.set(d.date, [...(groups.get(d.date) ?? []), d])
  }
  return [...groups]
}

/**
 * The runsheet's setup, on the checklist's setup screen (mdsetup): start
 * blank, from the usual shape, or from a copy of the open runsheet; which
 * Sunday and service; and the MD checklist's songs for Worship.
 */
export default function RunsheetSetup({ template, current, drafts, onCreate, onCancel, onOpen, opening, onOpenDraft }: Props) {
  const toast = useToast()
  const ids = {
    heading: useId(),
    date: useId(),
    time: useId(),
    timeHint: useId(),
    timeErr: useId(),
    title: useId(),
    church: useId(),
    drafts: useId(),
  }
  const [start, setStart] = useState<Start>('usual')
  const [date, setDate] = useState(() => current?.date ?? nextSunday())
  const [timeText, setTimeText] = useState(() => {
    // The next of this church's services not made yet for that Sunday.
    const day = current?.date ?? nextSunday()
    const next = template.services.find((m) => !drafts.some((d) => d.date === day && d.service === m))
    const m = next ?? template.services[0]
    return m === undefined ? '' : formatTime(m)
  })
  const [timeError, setTimeError] = useState(false)
  const [title, setTitle] = useState('')
  const [church, setChurch] = useState(template.church)
  const [deviceChecklist] = useState<Checklist | null>(loadChecklist)
  const [opened, setOpened] = useState<Checklist | null>(null)
  const [useSongs, setUseSongs] = useState(true)
  const [checklistError, setChecklistError] = useState<string | null>(null)
  const [readingChecklist, setReadingChecklist] = useState(false)
  const timeRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const service = parseTime(timeText)
  // The checklist opened here, else the one on this device if it's for this Sunday.
  const checklist = opened ?? (deviceChecklist?.date === date ? deviceChecklist : null)
  const songs = useMemo(() => (checklist ? songsFromChecklist(checklist) : []), [checklist])
  const withSongs = start !== 'copy' && useSongs && songs.length > 0

  function build(minutes: number): Runsheet {
    const meta = { date, service: minutes, title, church }
    const t = { ...template, church: church.trim() }
    if (start === 'copy' && current) {
      return { ...copyRunsheet(current, { service: minutes, date }), title: title.trim(), church: church.trim() }
    }
    if (start === 'blank') {
      const blank = buildBlank(meta, t)
      return withSongs ? (runsheetReducer(blank, { type: 'addSongs', rows: songRows(songs) }) ?? blank) : blank
    }
    return buildUsual(meta, t, withSongs ? songs : [])
  }

  // What Create will make, said in one line as the choices change.
  const preview = build(service ?? 600)
  const items = preview.rows.filter(isItem).length
  const sections = preview.rows.length - items
  const counts = `${plural(items, 'row')} in ${plural(sections, 'section')}`
  let summary: string
  if (service === null) summary = `${counts}. The times show once the service time reads as a time.`
  else {
    const t = computeTimes(preview)
    summary = `${counts}. Runs ${formatRange(t.first, t.last)}; the service starts at ${formatTime(service)}.`
  }

  function create() {
    if (service === null) {
      setTimeError(true)
      timeRef.current?.focus()
      return
    }
    onCreate(build(service), church.trim())
  }

  async function openChecklist(f: File) {
    setReadingChecklist(true)
    setChecklistError(null)
    try {
      const found = await openDocFile(f, [checklistCodec, runsheetCodec])
      if (found.codec !== checklistCodec) throw new DocFileError('other-tool', 'checklist', found.codec.words)
      const c = found.doc as Checklist
      setOpened(c)
      setUseSongs(true)
      const n = songsFromChecklist(c).length
      toast('success', n ? `Found ${plural(n, 'song')} in ${f.name}.` : `${f.name} has no songs yet.`)
    } catch (e) {
      const failed = e instanceof DocFileError ? e : null
      setChecklistError(
        failed?.reason === 'other-tool'
          ? 'That’s a runsheet, not the MD’s checklist. Open the checklist’s .md, PDF or image.'
          : openErrors(checklistCodec.words)[failed?.reason ?? 'damaged'],
      )
    } finally {
      setReadingChecklist(false)
    }
  }

  const hint = servicesHint(template.services)
  const describedBy = [timeError ? ids.timeErr : null, hint ? ids.timeHint : null].filter(Boolean).join(' ') || undefined
  const startHint =
    start === 'usual'
      ? 'Pre service, Service, Worship and Post service, with the rows most Sundays have and their usual lengths. No people yet.'
      : start === 'copy' && current
        ? `Every row, length, note and name of the ${formatTime(current.service)} runsheet, for the time below.`
        : 'One section and one row. Add the rest as you go.'
  const groups = byDate(drafts)

  return (
    <section className="mdsetup rs__setup" aria-labelledby={ids.heading}>
      <div className="mdsetup__intro">
        <div className="mdsetup__top">
          <h2 id={ids.heading} className="mdsetup__heading">
            Set up the runsheet
          </h2>
        </div>
        <p className="mdsetup__lede">
          One runsheet per service. Times count from the service time: rows before the first song count back from
          it, the rest follow on. You can add, move or remove anything afterwards.
        </p>
        <div className="mdsetup__open">
          <Button
            variant="secondary"
            loading={opening}
            leftSection={<IconFolderOpen size={18} aria-hidden="true" />}
            onClick={onOpen}
          >
            Open a saved runsheet
          </Button>
          <span className="mdsetup__open-hint">A .md file, or a PDF or image saved from here</span>
        </div>
        {groups.length > 0 && (
          <div className="rs__drafts" role="group" aria-labelledby={ids.drafts}>
            <span className="rs__drafts-label" id={ids.drafts}>
              On this device
            </span>
            <ul className="rs__drafts-list">
              {groups.map(([day, list]) => (
                <li key={day}>
                  <span className="rs__drafts-day">{shortDate(day)}</span>
                  {list.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className="mddetails__toggle rs__draft"
                      aria-current={current?.id === d.id ? 'true' : undefined}
                      aria-label={`Open the ${formatTime(d.service)} runsheet for ${dayMonth(day)}${current?.id === d.id ? ' (open now)' : ''}`}
                      onClick={() => onOpenDraft(d.id)}
                    >
                      {formatTime(d.service)}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <fieldset className="mdsetup__group">
        <legend className="mdsetup__legend">Start with</legend>
        <Segmented<Start>
          label="Start with"
          value={start}
          onChange={setStart}
          options={[
            { value: 'blank', label: 'Blank' },
            { value: 'usual', label: 'The usual shape' },
            ...(current ? [{ value: 'copy' as const, label: `Copy of the ${formatTime(current.service)}` }] : []),
          ]}
        />
        <p className="mdsetup__hint mdsetup__hint--after">{startHint}</p>
      </fieldset>

      <div className="mdsetup__meta rs__setupmeta">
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
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor={ids.time}>
            Service time
          </label>
          <TimeCombo
            id={ids.time}
            inputRef={timeRef}
            value={timeText}
            options={template.services}
            placeholder="e.g. 10am"
            invalid={timeError}
            describedBy={describedBy}
            onChange={(t) => {
              setTimeText(t)
              if (parseTime(t) !== null) setTimeError(false)
            }}
            onBlur={() => setTimeError(!!timeText.trim() && parseTime(timeText) === null)}
            onEnter={create}
          />
          {timeError && <FieldError id={ids.timeErr}>{TIME_ERROR}</FieldError>}
          {hint && (
            <span className="field__hint" id={ids.timeHint}>
              {hint}
            </span>
          )}
        </div>
        <div className="field rs__setup-occasion">
          <label className="field__label" htmlFor={ids.title}>
            Occasion <span className="field__optional">optional</span>
          </label>
          <input
            id={ids.title}
            className="input"
            value={title}
            placeholder="e.g. Christmas Day Celebration"
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="field rs__setup-church">
          <label className="field__label" htmlFor={ids.church}>
            Church or team name <span className="field__optional">optional</span>
          </label>
          <input
            id={ids.church}
            className="input"
            value={church}
            placeholder="Printed at the top of the sheet"
            onChange={(e) => setChurch(e.target.value)}
          />
        </div>
      </div>

      {start !== 'copy' && (
        <fieldset className="mdsetup__group">
          <legend className="mdsetup__legend">
            Songs <span className="field__optional">optional</span>
          </legend>
          {checklist && songs.length > 0 ? (
            <>
              <p className="rs__songsrc">
                {opened
                  ? `From the MD checklist you opened, for ${dayMonth(checklist.date)}.`
                  : `From the MD checklist on this device for ${dayMonth(checklist.date)}.`}
              </p>
              <Checkbox checked={useSongs} onChange={setUseSongs}>
                {`Add its ${plural(songs.length, 'song')} to Worship`}
              </Checkbox>
              {useSongs && (
                <ol className="sheetrows rs__songrows" aria-label="Songs from the MD checklist">
                  {songs.map((song, i) => (
                    <li key={i} className="sheetrow">
                      <span className="sheetrow__num tnum">{i + 1}</span>
                      <span className="sheetrow__main">
                        <span className="sheetrow__title">{song.title}</span>
                        <span className="sheetrow__meta">
                          {[song.key && `Key ${song.key}`, i === 0 && start === 'usual' && 'starts the service']
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="mdsetup__hint mdsetup__hint--after">
                {start === 'usual'
                  ? 'They go into Worship at 5 min each, in the checklist’s order. The first one starts the service.'
                  : 'They go in at 5 min each, in the checklist’s order.'}
              </p>
            </>
          ) : (
            <>
              <p className="rs__songsrc">
                {checklist
                  ? `The MD checklist for ${dayMonth(checklist.date)} has no songs yet.`
                  : `No MD checklist for ${dayMonth(date)} on this device.`}
              </p>
              <div className="mdsetup__open">
                <Button
                  variant="secondary"
                  loading={readingChecklist}
                  leftSection={<IconFolderOpen size={18} aria-hidden="true" />}
                  onClick={() => fileRef.current?.click()}
                >
                  Open the MD’s checklist…
                </Button>
                <span className="mdsetup__open-hint">Its .md file, or the PDF or image the MD sent</span>
              </div>
              {checklistError && <FieldError id={`${ids.date}-cl`}>{checklistError}</FieldError>}
              <p className="mdsetup__hint mdsetup__hint--after">
                Or skip this: Worship starts with one row, and you can add the songs later from the foot of the
                runsheet.
              </p>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept={DOC_OPEN_ACCEPT}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) openChecklist(f)
                }}
              />
            </>
          )}
        </fieldset>
      )}

      <div className="mdsetup__actions">
        <Button variant="primary" onClick={create}>
          Create runsheet
        </Button>
        {current && (
          <Button variant="ghost" onClick={onCancel}>
            Keep the current one
          </Button>
        )}
        <p className="mdsetup__summary" aria-live="polite">
          {summary}
        </p>
      </div>
    </section>
  )
}
