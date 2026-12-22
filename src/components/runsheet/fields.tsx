import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { IconAlertCircle, IconChevronDown } from '@tabler/icons-react'
import { composing } from '../../ui/fieldNav'
import {
  MAX_MINUTES,
  deltaMinutes,
  formatMinutes,
  formatTime,
  parseMinutes,
  parseTime,
  wrap,
} from '../../lib/runsheet-time'
import { moveWords } from './words'

/*
 * The runsheet's own fields: a row's start time and length in the margin,
 * and the service time's picker. Each keeps what's being typed to itself and
 * reaches the runsheet only when it reads as a time or a length.
 */

export const TIME_ERROR = 'Type a time like 6, 7:30 or 10.30am.'
export const LENGTH_ERROR = 'Type a length like 5, 90 or 1h30.'

const plainKey = (e: KeyboardEvent) => !(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)

/* ---- a row's start time ---------------------------------------------------- */

interface TimeFieldProps {
  /** The row's start, in minutes after midnight (unwrapped). */
  start: number
  /** The service time, for the preview of what typing a time will do. */
  service: number
  /** The row, for the field's name: "Start time, Countdown". */
  name: string
  /** A time was typed and confirmed: the whole sheet moves so this row starts then. */
  onCommit: (minutes: number) => void
}

/**
 * The start time in the margin: a real text field with the timetable's
 * figures drawn over it at rest (the MarginLabel precedent). While a
 * different time is typed, a ruled tip under it says what Enter will do.
 */
export function TimeField({ start, service, name, onCommit }: TimeFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const tipId = useId()
  const shown = formatTime(start)
  const now = wrap(start)

  const text = draft ?? shown
  const parsed = draft === null ? null : parseTime(draft, now)
  const d = parsed === null ? 0 : deltaMinutes(now, parsed)
  const tip = invalid
    ? TIME_ERROR
    : d
      ? `Enter moves every row ${moveWords(d)}. The service would start ${formatTime(service + d)}.`
      : null

  function commit(): boolean {
    if (draft === null) return true
    const m = parseTime(draft, now)
    if (m === null) {
      if (!draft.trim()) {
        setDraft(shown)
        return true
      }
      setInvalid(true)
      return false
    }
    setInvalid(false)
    if (deltaMinutes(now, m)) onCommit(m)
    setDraft(formatTime(m))
    return true
  }

  const num = shown.slice(0, -2)
  const ampm = shown.slice(-2)

  return (
    <label className="rs__time">
      <input
        className="rs__time-input"
        value={text}
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        aria-label={`Start time, ${name}`}
        aria-invalid={invalid || undefined}
        aria-describedby={tip ? tipId : undefined}
        onFocus={(e) => {
          setDraft(shown)
          const el = e.currentTarget
          requestAnimationFrame(() => document.activeElement === el && el.select())
        }}
        onChange={(e) => {
          setDraft(e.target.value)
          setInvalid(false)
        }}
        onBlur={() => {
          if (!commit()) setInvalid(false)
          setDraft(null)
        }}
        onKeyDown={(e) => {
          if (composing(e)) return
          if (e.key === 'Enter' && plainKey(e)) {
            e.preventDefault()
            if (commit()) e.currentTarget.select()
          } else if (e.key === 'Escape' && draft !== null && (draft !== shown || invalid)) {
            // Esc puts the time back; a second Esc selects the row.
            e.preventDefault()
            setDraft(shown)
            setInvalid(false)
          }
        }}
      />
      <span className="rs__time-face" aria-hidden="true">
        <span className="rs__time-num">
          {num}
          <small>{ampm}</small>
        </span>
      </span>
      {tip && (
        <span className="rs__timetip" id={tipId} role={invalid ? 'alert' : undefined} data-error={invalid || undefined}>
          {tip}
        </span>
      )}
    </label>
  )
}

/* ---- a row's length --------------------------------------------------------- */

interface LengthFieldProps {
  minutes: number
  name: string
  /** `step` from ↑/↓, `typed` when a typed length is confirmed. */
  onChange: (minutes: number, via: 'step' | 'typed') => void
  /** Enter, after a good length: on to the next field. */
  onEnter?: () => void
  ref?: RefObject<HTMLInputElement | null>
}

/**
 * The length: a spinbutton that reads as words ("5 min"). ↑/↓ change it by
 * one minute, Shift by five; a typed length ("90", "1h30", "1:30") counts
 * once it's confirmed. Empty is a marker row with no length.
 */
export function LengthField({ minutes, name, onChange, onEnter, ref }: LengthFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const tipId = useId()
  const shown = minutes ? formatMinutes(minutes) : ''
  const parsed = draft === null ? null : parseMinutes(draft)
  // The echo: what a typed length reads as, while it differs from what's shown.
  const echo = draft !== null && parsed !== null && draft.trim() && formatMinutes(parsed) !== draft.trim()
  const tip = invalid ? LENGTH_ERROR : echo ? (parsed ? formatMinutes(parsed) : 'No length') : null

  function commit(): boolean {
    if (draft === null) return true
    const m = parseMinutes(draft)
    if (m === null) {
      setInvalid(true)
      return false
    }
    setInvalid(false)
    if (m !== minutes) onChange(m, 'typed')
    setDraft(m ? formatMinutes(m) : '')
    return true
  }

  function step(by: number) {
    const base = draft !== null ? (parseMinutes(draft) ?? minutes) : minutes
    const next = Math.max(0, Math.min(MAX_MINUTES, base + by))
    setInvalid(false)
    setDraft(next ? formatMinutes(next) : '')
    if (next !== minutes) onChange(next, 'step')
  }

  return (
    <span className="rs__lenwrap">
      <input
        ref={ref}
        className="rs__len"
        role="spinbutton"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-label={`Length, ${name}`}
        aria-valuenow={minutes}
        aria-valuemin={0}
        aria-valuemax={MAX_MINUTES}
        aria-valuetext={minutes ? formatMinutes(minutes).replace('min', 'minutes') : 'No length'}
        aria-invalid={invalid || undefined}
        aria-describedby={tip ? tipId : undefined}
        placeholder="length"
        value={draft ?? shown}
        onFocus={(e) => {
          setDraft(shown)
          const el = e.currentTarget
          requestAnimationFrame(() => document.activeElement === el && el.select())
        }}
        onChange={(e) => {
          setDraft(e.target.value)
          setInvalid(false)
        }}
        onBlur={() => {
          commit()
          setInvalid(false)
          setDraft(null)
        }}
        onKeyDown={(e) => {
          if (composing(e)) return
          if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !(e.altKey || e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            step((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1))
          } else if (e.key === 'Enter' && plainKey(e)) {
            e.preventDefault()
            if (commit()) onEnter?.()
          } else if (e.key === 'Escape' && draft !== null && (draft !== shown || invalid)) {
            e.preventDefault()
            setDraft(shown)
            setInvalid(false)
          }
        }}
      />
      {tip && (
        <span className="rs__timetip rs__lentip" id={tipId} role={invalid ? 'alert' : undefined} data-error={invalid || undefined}>
          {tip}
        </span>
      )}
    </span>
  )
}

/* ---- the service time's picker ------------------------------------------------ */

interface TimeComboProps {
  id: string
  value: string
  onChange: (text: string) => void
  /** This church's service times, offered as a list. */
  options: number[]
  invalid?: boolean
  describedBy?: string
  inputRef?: RefObject<HTMLInputElement | null>
  /** Enter with the list shut. */
  onEnter?: () => void
  onBlur?: () => void
  placeholder?: string
}

/**
 * One field for the service time: type any time, or pick one of this
 * church's services from the list. (A segmented control beside it would be
 * two controls for one value.)
 */
export function TimeCombo({
  id,
  value,
  onChange,
  options,
  invalid,
  describedBy,
  inputRef,
  onEnter,
  onBlur,
  placeholder,
}: TimeComboProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = `${id}-list`
  const own = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? own
  const hasList = options.length > 0

  useEffect(() => {
    if (!open) setActive(-1)
  }, [open])

  function choose(m: number) {
    onChange(formatTime(m))
    setOpen(false)
    ref.current?.focus()
  }

  return (
    <div className="combobox rs__timecombo" data-open={open}>
      <div className="combobox__control">
        <input
          id={id}
          ref={ref}
          className="input"
          type="text"
          role={hasList ? 'combobox' : undefined}
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          aria-expanded={hasList ? open : undefined}
          aria-controls={hasList && open ? listId : undefined}
          aria-autocomplete={hasList ? 'none' : undefined}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            setOpen(false)
            onBlur?.()
          }}
          onClick={() => hasList && setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (composing(e)) return
            if (hasList && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault()
              if (!open) return setOpen(true)
              const dir = e.key === 'ArrowDown' ? 1 : -1
              setActive((i) => (i + dir + options.length + (i < 0 && dir < 0 ? 1 : 0)) % options.length)
            } else if (e.key === 'Enter') {
              if (open && active >= 0) {
                e.preventDefault()
                choose(options[active])
              } else if (onEnter) {
                e.preventDefault()
                setOpen(false)
                onEnter()
              }
            } else if (e.key === 'Escape' && open) {
              e.preventDefault()
              setOpen(false)
            }
          }}
        />
        {hasList && (
          <span className="combobox__caret" aria-hidden="true">
            <IconChevronDown size={16} />
          </span>
        )}
      </div>
      {open && hasList && (
        <ul
          className="combobox__list"
          id={listId}
          role="listbox"
          aria-label="This church’s services"
          onMouseDown={(e) => e.preventDefault()}
        >
          {options.map((m, i) => (
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events
            <li
              key={m}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={parseTime(value) === m}
              data-active={i === active}
              className="combobox__option"
              onPointerMove={() => setActive(i)}
              onClick={() => choose(m)}
            >
              <span>{formatTime(m)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The shared field error, under a field. */
export function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <span className="field__error" id={id}>
      <IconAlertCircle size={14} aria-hidden="true" />
      {children}
    </span>
  )
}

/** "This church: 6:00am, 7:30am or 10:30am". */
export function servicesHint(services: number[]): string | null {
  if (!services.length) return null
  const t = services.map(formatTime)
  const list = t.length > 1 ? `${t.slice(0, -1).join(', ')} or ${t[t.length - 1]}` : t[0]
  return `This church: ${list}`
}
