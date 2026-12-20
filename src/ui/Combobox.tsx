import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { IconChevronDown, IconCheck } from '@tabler/icons-react'

export interface Option {
  value: string
  label: string
  /** Optional trailing detail, e.g. the English book name. */
  sub?: string
  /** More words it can be found by, not shown. */
  keywords?: string
  /**
   * Other names for the same choice, e.g. D# for Eb. Typed in full, one finds
   * its option first; shown as "also D#" where there's no sub.
   */
  aliases?: string[]
}

interface Props {
  label: string
  value: string | null
  onChange: (value: string) => void
  options: Option[]
  placeholder?: string
  disabled?: boolean
  /** Show a filter input behaviour; off for short numeric lists. */
  searchable?: boolean
  hint?: string
  error?: string | null
  loading?: boolean
  /** Tamil labels need the Tamil face. */
  optionClassName?: string
  /** Keep the label for assistive tech only, when the context already names it. */
  hideLabel?: boolean
  /** Extra class on the outer field, for a variant. */
  className?: string
  /** Options that start with what's typed, or have a word that does, come first. */
  preferPrefix?: boolean
  /**
   * Tab takes the highlighted option, as a select does, then moves on. Only
   * once something's been typed or arrowed to: tabbing past changes nothing.
   */
  commitOnTab?: boolean
  /** Leaving the field after typing takes the highlighted option, so a typed choice isn't dropped. */
  commitOnBlur?: boolean
  /** Enter or Tab with typed text that matches nothing: the text, so it isn't lost. */
  onNoMatch?: (typed: string, via: 'enter' | 'tab') => void
  /** Sees each key first; preventDefault() keeps the built-in handling out. */
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
  /** A choice was made from the list, and how. */
  onCommit?: (via: 'enter' | 'tab' | 'click') => void
}

/**
 * ARIA 1.2 editable combobox. The input doubles as the filter; the listbox is
 * absolutely positioned and every ancestor keeps `overflow: visible` so it is
 * never clipped.
 */
export function Combobox({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  searchable = false,
  hint,
  error,
  loading,
  optionClassName,
  hideLabel,
  className,
  preferPrefix,
  commitOnTab,
  commitOnBlur,
  onNoMatch,
  onKeyDown: onKeyDownProp,
  onCommit,
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  // Arrowed through the list since it opened: the highlight is a choice.
  const moved = useRef(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const id = useId()
  const listId = `${id}-list`
  const errorId = `${id}-error`
  const hintId = `${id}-hint`

  const selected = options.find((o) => o.value === value) ?? null

  const filtered = useMemo(() => {
    if (!open || !query.trim()) return options
    const q = query.trim().toLowerCase()
    const aliases = (o: Option) => (o.aliases ?? []).map((a) => a.toLowerCase())
    const found = options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.sub?.toLowerCase().includes(q) ||
        o.keywords?.toLowerCase().includes(q) ||
        aliases(o).some((a) => a.includes(q)),
    )
    if (!preferPrefix) return found
    // "ch" → Chorus, Chords, then Pre-chorus. The sort is stable, so each
    // rank keeps the list's own order.
    const rank = (o: Option) => {
      const label = o.label.toLowerCase()
      // Typed in full ("G"), it beats the longer ones it starts (Gb, G#m);
      // so does another name typed in full ("d#" is Eb, before D#m).
      if (label === q) return -2
      if (aliases(o).includes(q)) return -1
      if (label.startsWith(q)) return 0
      const words = [label, o.sub ?? '', o.keywords ?? '', ...aliases(o)].join(' ').toLowerCase()
      return words.split(/[\s-]+/).some((w) => w.startsWith(q)) ? 1 : 2
    }
    return found.map((o) => [rank(o), o] as const).sort((a, b) => a[0] - b[0]).map(([, o]) => o)
  }, [options, query, open, preferPrefix])

  // Keep the active option in view as the user arrows through.
  useEffect(() => {
    if (!open || !listRef.current) return
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  // Open onto the current selection rather than the top of the list.
  useEffect(() => {
    if (!open) return
    moved.current = false
    const i = filtered.findIndex((o) => o.value === value)
    setActiveIndex(i >= 0 ? i : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (rootRef.current?.contains(e.target as Node)) return
      commitTyped()
      close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // This render's state, for the outside-press listener and blur, which can
  // run before the next render.
  const live = useRef({ open, query, filtered, activeIndex, onChange })
  live.current = { open, query, filtered, activeIndex, onChange }

  function close() {
    live.current.open = false
    setOpen(false)
    setQuery('')
  }

  /** With commitOnBlur: what was typed, left by pressing or tabbing away, takes its highlighted match. */
  function commitTyped() {
    const { open, query, filtered, activeIndex, onChange } = live.current
    const option = filtered[activeIndex]
    if (!commitOnBlur || !open || !query.trim() || !option) return
    close()
    onChange(option.value)
  }

  function commit(option: Option, via: 'enter' | 'tab' | 'click') {
    onChange(option.value)
    close()
    // Tab moves on by itself; the others stay here unless onCommit moves on,
    // with the choice selected, so typing again replaces it.
    if (via !== 'tab') {
      inputRef.current?.focus()
      requestAnimationFrame(() => {
        if (searchable && document.activeElement === inputRef.current) inputRef.current?.select()
      })
    }
    onCommit?.(via)
  }

  /** Something's been typed or arrowed to: Tab and leaving take the highlight. */
  const chosen = () => open && (query.trim() !== '' || moved.current) && !!filtered[activeIndex]

  /** Typed text that matches nothing goes to onNoMatch, if it's wanted, instead of away. */
  function noMatch(e: React.KeyboardEvent<HTMLInputElement>, via: 'enter' | 'tab') {
    const typed = query.trim()
    if (!open || !onNoMatch || !typed || filtered.length > 0) return false
    e.preventDefault()
    close()
    onNoMatch(typed, via)
    return true
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    onKeyDownProp?.(e)
    // An IME (Tamil input) is mid-word: Enter and Tab are its own.
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault()
        if (!open) {
          setOpen(true)
          return
        }
        if (filtered.length === 0) return
        moved.current = true
        const dir = e.key === 'ArrowDown' ? 1 : -1
        setActiveIndex((i) => (i + dir + filtered.length) % filtered.length)
        break
      }
      case 'Home':
        if (open) {
          e.preventDefault()
          setActiveIndex(0)
        }
        break
      case 'End':
        if (open) {
          e.preventDefault()
          setActiveIndex(filtered.length - 1)
        }
        break
      case 'Enter':
        if (open && filtered[activeIndex]) {
          e.preventDefault()
          commit(filtered[activeIndex], 'enter')
        } else noMatch(e, 'enter')
        break
      case 'Escape':
        if (open) {
          e.preventDefault()
          close()
        }
        break
      case 'Tab':
        if (commitOnTab && !e.shiftKey && chosen()) commit(filtered[activeIndex], 'tab')
        else if (!e.shiftKey && noMatch(e, 'tab')) return
        else if (open) close()
        break
    }
  }

  // Closed: the input displays the selection. Open: it displays the query.
  const displayValue = open ? query : (selected?.label ?? '')

  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined

  return (
    <div className={className ? `field ${className}` : 'field'}>
      <label className={hideLabel ? 'visually-hidden' : 'field__label'} htmlFor={id}>
        {label}
      </label>

      <div className="combobox" ref={rootRef} data-open={open}>
        <div className="combobox__control">
          <input
            id={id}
            ref={inputRef}
            className={`input ${optionClassName ?? ''}`}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete={searchable ? 'list' : 'none'}
            aria-activedescendant={
              open && filtered[activeIndex] ? `${id}-opt-${activeIndex}` : undefined
            }
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            disabled={disabled || loading}
            placeholder={loading ? 'Loading…' : placeholder}
            value={displayValue}
            readOnly={!searchable}
            onChange={(e) => {
              if (!searchable) return
              setQuery(e.target.value)
              setActiveIndex(0)
              if (!open) setOpen(true)
            }}
            onKeyDown={onKeyDown}
            // A typed choice left by clicking away is still chosen. (Pressing
            // an option keeps focus here, so this never races a pick.)
            onBlur={commitTyped}
            // Typing replaces the shown choice rather than appending to it.
            onFocus={(e) => searchable && e.currentTarget.select()}
            onClick={() => !disabled && !loading && setOpen((o) => !o)}
          />
          <span className="combobox__caret" aria-hidden="true">
            <IconChevronDown size={16} />
          </span>
        </div>

        {open && (
          <ul
            className="combobox__list"
            id={listId}
            role="listbox"
            ref={listRef}
            aria-label={label}
            // Pressing an option keeps focus in the field, so its blur never races the pick.
            onMouseDown={(e) => e.preventDefault()}
          >
            {filtered.length === 0 && (
              <li className="combobox__empty">No match for “{query}”</li>
            )}
            {filtered.map((o, i) => {
              const isSelected = o.value === value
              const sub = o.sub ?? (o.aliases?.length ? `also ${o.aliases.join(', ')}` : undefined)
              return (
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                <li
                  key={o.value}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={isSelected}
                  data-active={i === activeIndex}
                  className={`combobox__option ${optionClassName ?? ''}`}
                  onPointerMove={() => setActiveIndex(i)}
                  onClick={() => commit(o, 'click')}
                >
                  <span>{o.label}</span>
                  {isSelected ? (
                    <IconCheck size={16} aria-hidden="true" />
                  ) : sub ? (
                    <span className="combobox__option-sub">{sub}</span>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {error ? (
        <span className="field__error" id={errorId}>
          {error}
        </span>
      ) : hint ? (
        <span className="field__hint" id={hintId}>
          {hint}
        </span>
      ) : null}
    </div>
  )
}
