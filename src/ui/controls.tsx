import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent, ReactNode, RefObject, TextareaHTMLAttributes } from 'react'
import {
  IconCheck,
  IconChevronRight,
  IconMinus,
  IconPhotoUp,
  IconPlus,
  IconSlash,
  IconX,
} from '@tabler/icons-react'
import { IconButton } from './Button'

/* ---- Slider -------------------------------------------------------------
 * Native <input type=range>: keyboard, ARIA and screen-reader support for
 * free. Only the skin is ours. `--pct` drives the filled portion of the track.
 *
 * The thumb, track and readout move live; onChange waits until the adjustment
 * is done, because it redraws every image.
 */

// The keys that move a range input.
const SLIDER_KEYS = /^(Arrow|Page|Home|End)/

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  /** Called once the adjustment is done: on release, not while it moves. */
  onChange: (v: number) => void
  /** Rendered readout; defaults to `${value}${unit}`. */
  format?: (v: number) => string
  unit?: string
  disabled?: boolean
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  unit = '',
  disabled,
}: SliderProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<number | null>(null)
  const shown = draft ?? value
  const pct = max > min ? ((shown - min) / (max - min)) * 100 : 0
  const readout = format ? format(shown) : `${shown}${unit}`

  // The latest of each, for events that can run before the next render.
  const live = useRef({ draft, value, onChange })
  live.current = { draft, value, onChange }
  const keyHeld = useRef(false)

  function track(next: number | null) {
    live.current.draft = next
    setDraft(next)
  }

  function commit() {
    const { draft, value, onChange } = live.current
    keyHeld.current = false
    if (draft === null) return
    track(null)
    if (draft !== value) onChange(draft)
  }

  // React's onChange is the native `input` event, which fires all through a
  // drag. The native `change` fires on release, and for assistive tech. A held
  // arrow key fires it on every repeat, so that waits for keyup.
  useEffect(() => {
    const el = inputRef.current
    const onRelease = () => {
      if (!keyHeld.current) commit()
    }
    el?.addEventListener('change', onRelease)
    return () => el?.removeEventListener('change', onRelease)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Changed from outside, e.g. by Reset: that wins over a draft.
  useLayoutEffect(() => track(null), [value])

  return (
    <div>
      <div className="slider__head">
        <label className="slider__label" htmlFor={id}>
          {label}
        </label>
        <span className="slider__value" aria-hidden="true">
          {readout}
        </span>
      </div>
      <input
        id={id}
        ref={inputRef}
        className="slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        disabled={disabled}
        aria-valuetext={readout}
        onChange={(e) => track(Number(e.target.value))}
        onKeyDown={(e) => {
          if (SLIDER_KEYS.test(e.key)) keyHeld.current = true
        }}
        onKeyUp={() => {
          if (keyHeld.current) commit()
        }}
        onBlur={commit}
        // An interrupted touch ends without a `change`.
        onTouchCancel={commit}
        style={{ '--pct': `${pct}%` } as CSSProperties}
      />
    </div>
  )
}

/* ---- ColorField --------------------------------------------------------- */

const HEX = /^#[0-9a-f]{6}$/i

interface ColorFieldProps {
  label: string
  value: string
  onChange: (hex: string) => void
  /** Ready colours: a bare hex, or one with a name, which shows a check when chosen. */
  swatches?: (string | Swatch)[]
}

export interface Swatch {
  value: string
  name: string
  /** White that stands for no colour at all: drawn with a line through it. */
  none?: boolean
}

export function ColorField({ label, value, onChange, swatches = [] }: ColorFieldProps) {
  const id = useId()
  // Free text can be mid-edit ("#ff"), so the input keeps its own draft and
  // only publishes once the value is a complete hex.
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? value

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="colorfield">
        <span className="colorfield__swatch">
          <input
            type="color"
            value={HEX.test(value) ? value : '#000000'}
            onChange={(e) => {
              setDraft(null)
              onChange(e.target.value)
            }}
            aria-label={`${label} — colour picker`}
          />
        </span>
        <input
          id={id}
          className="input colorfield__hex"
          type="text"
          spellCheck={false}
          value={shown}
          aria-invalid={!HEX.test(shown) || undefined}
          onChange={(e) => {
            const next = e.target.value
            setDraft(next)
            if (HEX.test(next)) onChange(next)
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
      {swatches.length > 0 && (
        <div className="swatches">
          {swatches.map((s) => {
            const { value: hex, name, none } = typeof s === 'string' ? { value: s, name: null, none: false } : s
            const chosen = hex.toLowerCase() === value.toLowerCase()
            return (
              <button
                key={hex}
                type="button"
                className={name ? 'swatches__item swatches__item--named' : 'swatches__item'}
                style={{ background: hex }}
                aria-label={name ? `${label}: ${name}` : `Use ${hex}`}
                title={name ?? undefined}
                aria-pressed={chosen}
                onClick={() => {
                  setDraft(null)
                  onChange(hex)
                }}
              >
                {name && chosen ? (
                  <span className="swatches__check">
                    <IconCheck size={14} stroke={3} aria-hidden="true" />
                  </span>
                ) : (
                  none && <IconSlash size={24} aria-hidden="true" />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ---- FileDrop ----------------------------------------------------------- */

interface FileDropProps {
  label: string
  hint: string
  /** One file: shown as a pill once picked. Ignored with `onPickFiles`. */
  fileName?: string | null
  onPick?: (file: File | null) => void
  /** Several files at once; the drop stays open for more. */
  onPickFiles?: (files: File[]) => void
  accept?: string
  icon?: ReactNode
}

export function FileDrop({
  label,
  hint,
  fileName = null,
  onPick,
  onPickFiles,
  accept = 'image/*',
  icon,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function take(list: FileList | null | undefined) {
    const files = Array.from(list ?? [])
    if (onPickFiles) {
      if (files.length) onPickFiles(files)
    } else if (files[0]) onPick?.(files[0])
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    take(e.dataTransfer.files)
  }

  if (fileName && !onPickFiles) {
    return (
      <div className="filepill">
        <span className="filepill__name" title={fileName}>
          {fileName}
        </span>
        <IconButton
          label="Remove border image"
          onClick={() => {
            onPick?.(null)
            if (inputRef.current) inputRef.current.value = ''
          }}
        >
          <IconX size={16} />
        </IconButton>
      </div>
    )
  }

  return (
    <>
      {/* The label *is* the drop target, so click and keyboard both reach the
          input without a redundant tabbable wrapper. */}
      <label
        className="filedrop"
        data-dragging={dragging}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        {icon ?? <IconPhotoUp size={22} aria-hidden="true" />}
        <span className="filedrop__title">{label}</span>
        <span className="filedrop__hint">{hint}</span>
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          accept={accept}
          multiple={!!onPickFiles}
          onChange={(e) => {
            if (onPickFiles) {
              take(e.target.files)
              // Cleared so the same files can be picked again.
              e.target.value = ''
            } else onPick?.(e.target.files?.[0] ?? null)
          }}
        />
      </label>
    </>
  )
}

/* ---- Segmented (radiogroup) ---------------------------------------------
 * Real radios under the skin: arrow keys, roving focus and grouping all come
 * from the platform.
 */

interface SegmentedProps<T extends string> {
  label: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  size?: 'md' | 'sm'
}

export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  size = 'md',
}: SegmentedProps<T>) {
  const name = useId()
  return (
    <div
      className={size === 'sm' ? 'segmented segmented--sm' : 'segmented'}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((o) => (
        <label key={o.value} className="segmented__option">
          <input
            className="visually-hidden"
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
          />
          {o.label}
        </label>
      ))}
    </div>
  )
}

/* ---- Disclosure --------------------------------------------------------- */

export function Disclosure({
  title,
  children,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  className,
}: {
  title: string
  children: ReactNode
  defaultOpen?: boolean
  /** Controlled, e.g. to remember it between visits; otherwise it keeps its own state. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen)
  const open = openProp ?? ownOpen
  const id = useId()
  return (
    <div className={className ? `disclosure ${className}` : 'disclosure'}>
      <button
        type="button"
        className="disclosure__trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (openProp === undefined) setOwnOpen(!open)
          onOpenChange?.(!open)
        }}
      >
        <span>{title}</span>
        <IconChevronRight size={16} className="disclosure__chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="disclosure__panel" id={id}>
          {children}
        </div>
      )}
    </div>
  )
}

/* ---- Skeleton ----------------------------------------------------------- */

export function Skeleton({ height, width = '100%' }: { height: string; width?: string }) {
  return <div className="skeleton" style={{ height, width }} aria-hidden="true" />
}

/* ---- Stepper ------------------------------------------------------------
 * A typed number with − / + either side. The input stays a real number field
 * so a count can also be typed, and screen readers get spinbutton semantics.
 */

interface StepperProps {
  label: string
  value: number
  min?: number
  max?: number
  onChange: (v: number) => void
  /** Keep the label for assistive tech only, when the row already names it. */
  hideLabel?: boolean
}

export function Stepper({ label, value, min = 0, max = 20, onChange, hideLabel }: StepperProps) {
  const id = useId()
  const clamp = (n: number) => Math.max(min, Math.min(max, n))
  return (
    <div className="stepper">
      <label className={hideLabel ? 'visually-hidden' : 'field__label'} htmlFor={id}>
        {label}
      </label>
      <div className="stepper__control">
        <IconButton
          label={`Fewer: ${label}`}
          className="stepper__btn"
          disabled={value <= min}
          onClick={() => onChange(clamp(value - 1))}
        >
          <IconMinus size={16} />
        </IconButton>
        <input
          id={id}
          className="stepper__input tnum"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const n = Number.parseInt(e.target.value, 10)
            onChange(Number.isNaN(n) ? min : clamp(n))
          }}
        />
        <IconButton
          label={`More: ${label}`}
          className="stepper__btn"
          disabled={value >= max}
          onClick={() => onChange(clamp(value + 1))}
        >
          <IconPlus size={16} />
        </IconButton>
      </div>
    </div>
  )
}

/* ---- Checkbox -----------------------------------------------------------
 * A native checkbox with its words. Drawn as an outlined box that shows a
 * check when on: no fill, so on the cloth white fill stays the one primary.
 */

interface CheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}

export function Checkbox({ checked, onChange, children }: CheckboxProps) {
  return (
    <label className="check">
      <input
        type="checkbox"
        className="check__box"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  )
}

/* ---- ToggleChip ---------------------------------------------------------
 * An on/off pill. State is carried by a check icon and the pressed outline,
 * not by colour alone.
 */

interface ToggleChipProps {
  pressed: boolean
  onChange: (pressed: boolean) => void
  children: ReactNode
}

export function ToggleChip({ pressed, onChange, children }: ToggleChipProps) {
  return (
    <button
      type="button"
      className="chip"
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
    >
      <span className="chip__mark" aria-hidden="true">
        {pressed ? <IconCheck size={14} /> : <IconPlus size={14} />}
      </span>
      {children}
    </button>
  )
}

/* ---- AutoTextarea -------------------------------------------------------
 * Grows with its content so a long note never hides behind a scrollbar on a
 * phone. CSS `field-sizing: content` does it natively; elsewhere the height is
 * set from scrollHeight.
 */

const NATIVE_SIZING =
  typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content')

export function AutoTextarea({
  className,
  value,
  ref: outerRef,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  value: string
  ref?: RefObject<HTMLTextAreaElement | null>
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || NATIVE_SIZING) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])

  return (
    <textarea
      ref={(el) => {
        ref.current = el
        if (outerRef) outerRef.current = el
      }}
      rows={1}
      className={['input', 'autotext', className].filter(Boolean).join(' ')}
      value={value}
      {...rest}
    />
  )
}
