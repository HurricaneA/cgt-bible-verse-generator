import { useId, useRef, useState } from 'react'
import { IconX } from '@tabler/icons-react'
import { Button, IconButton } from '../../ui/Button'
import { Segmented } from '../../ui/controls'
import { peopleColumn, type Runsheet, type RunsheetTemplate } from '../../lib/runsheet'
import type { DraftInfo } from '../../lib/runsheet-drafts'
import { runsheetBase } from '../../lib/runsheet-file'
import { formatTime, parseTime } from '../../lib/runsheet-time'
import { FieldError, TIME_ERROR, TimeCombo } from './fields'

interface Props {
  id: string
  rs: Runsheet
  template: RunsheetTemplate
  drafts: DraftInfo[]
  /** The file name is a file of its own on this device (File System Access). */
  canWriteFiles: boolean
  /** This runsheet saves to a file; otherwise it lives in this browser only. */
  linked: boolean
  onMake: (service: number, clearPeople: boolean) => void
  onClose: () => void
}

const OTHER = 'other'

/**
 * Duplicate for another service: the same rows, lengths and teams for one of
 * this church's other service times, as a runsheet (and a file) of its own.
 */
export default function DuplicateTray({ id, rs, template, drafts, canWriteFiles, linked, onMake, onClose }: Props) {
  const ids = { other: useId(), err: useId() }
  const others = template.services.filter((m) => m !== rs.service)
  const [choice, setChoice] = useState<string>(others.length ? String(others[0]) : OTHER)
  const [otherText, setOtherText] = useState('')
  const [error, setError] = useState(false)
  const [clear, setClear] = useState<'keep' | 'clear'>('clear')
  const otherRef = useRef<HTMLInputElement>(null)
  const people = peopleColumn(rs)

  const made = (m: number) => drafts.some((d) => d.date === rs.date && d.service === m && d.id !== rs.id)
  const service = choice === OTHER ? parseTime(otherText) : Number(choice)
  const target = service === null ? null : formatTime(service)
  const current = formatTime(rs.service)
  const replaces = service !== null && made(service)
  const file = service === null ? null : `${runsheetBase({ date: rs.date, service })}.md`

  function make() {
    if (service === null) {
      setError(true)
      otherRef.current?.focus()
      return
    }
    if (service === rs.service) {
      setError(true)
      otherRef.current?.focus()
      return
    }
    onMake(service, !!people && clear === 'clear')
  }

  return (
    <div
      className="tray rs__duptray"
      id={id}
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
          Duplicate for another service
        </span>
        <IconButton label="Close" onClick={onClose}>
          <IconX size={16} aria-hidden="true" />
        </IconButton>
      </div>

      {/* With no other service known yet, "Other…" alone is no choice: the field shows. */}
      {others.length > 0 && (
        <div className="rs__dupfield">
          <span className="field__label">Service time</span>
          <Segmented
            label="Service time"
            size="sm"
            value={choice}
            onChange={(v) => {
              setChoice(v)
              setError(false)
              if (v === OTHER) requestAnimationFrame(() => otherRef.current?.focus())
            }}
            options={[
              ...others.map((m) => ({
                value: String(m),
                label: `${formatTime(m)}${made(m) ? ' · made' : ''}`,
              })),
              { value: OTHER, label: 'Other…' },
            ]}
          />
        </div>
      )}

      {choice === OTHER && (
        <div className="field rs__dupother">
          <label className="field__label" htmlFor={ids.other}>
            {others.length ? 'Other service time' : 'Service time'}
          </label>
          <TimeCombo
            id={ids.other}
            inputRef={otherRef}
            value={otherText}
            options={[]}
            placeholder="e.g. 7.30am"
            invalid={error}
            describedBy={error ? ids.err : undefined}
            onChange={(t) => {
              setOtherText(t)
              setError(false)
            }}
            onEnter={make}
          />
          {error && (
            <FieldError id={ids.err}>
              {service === rs.service ? `This runsheet is already the ${current} service.` : TIME_ERROR}
            </FieldError>
          )}
        </div>
      )}

      {people && (
        <div className="rs__dupfield">
          <span className="field__label">People column</span>
          <Segmented
            label="People column"
            size="sm"
            value={clear}
            onChange={setClear}
            options={[
              { value: 'keep', label: 'Keep the names' },
              { value: 'clear', label: 'Clear the names' },
            ]}
          />
          <span className="mdsetup__hint">
            Clearing empties the People column only: the rows, lengths, notes and other teams come across.
          </span>
        </div>
      )}

      {/* What Make does, before a time is chosen as well as after. */}
      <p className="rs__dupfile">
        {replaces
          ? `Replaces the ${target} runsheet already on this device.`
          : canWriteFiles
            ? `${file ? `Saves as ${file}, a new file.` : 'Saves as a new file named for the time you choose.'} The ${current} runsheet stays as it is, ${linked ? 'in its own file and on this device' : 'in this browser'}.`
            : 'Both stay on this device. Save downloads each as its own .md.'}
      </p>

      <div className="rs__dupactions">
        <Button variant="primary" onClick={make}>
          {target && service !== rs.service
            ? replaces
              ? `Replace the ${target} runsheet`
              : `Make and open the ${target} runsheet`
            : 'Make and open the runsheet'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
