import type { KeyboardEvent } from 'react'
import { caretLines } from './caret'

/*
 * Moving between an editor's writing fields from the keyboard, the way lines
 * move in a document. Fields opt in with data-nav:
 *   "line"  one line: Enter goes on to the next field.
 *   "text"  may wrap or hold line breaks: Enter goes on, ⇧Enter is a new line.
 * The scope is the nearest ancestor with data-nav-scope. ↑/↓ leave a field
 * only from its first/last visual line, so they still move the caret inside a
 * long note. Pickers, dates and buttons are not in this path: they use the
 * arrow keys themselves, and Tab still reaches them.
 */

export type NavField = HTMLInputElement | HTMLTextAreaElement

/** The writing fields in `scope`, in page order, leaving out hidden ones. */
export function navFields(scope: ParentNode): NavField[] {
  return Array.from(scope.querySelectorAll<NavField>('[data-nav]')).filter(
    (f) => !f.disabled && f.getClientRects().length > 0,
  )
}

export function navScope(el: Element): ParentNode {
  return el.closest('[data-nav-scope]') ?? document
}

/** Focuses a field with the caret at its start or end. */
export function focusField(el: NavField, at: 'start' | 'end') {
  el.focus()
  const i = at === 'start' ? 0 : el.value.length
  el.setSelectionRange(i, i)
}

/** Steps from `from` to the next (1) or previous (-1) field; false at the ends. */
export function stepField(from: NavField, dir: 1 | -1, at: 'start' | 'end'): boolean {
  const fields = navFields(navScope(from))
  const i = fields.indexOf(from)
  const next = i < 0 ? undefined : fields[i + dir]
  if (!next) return false
  focusField(next, at)
  return true
}

/** An IME is mid-word (Tamil input uses these): its keys are not ours. */
export function composing(e: KeyboardEvent) {
  return e.nativeEvent.isComposing || e.keyCode === 229
}

/** One keydown handler on the editor; rows that handle a key first prevent it. */
export function fieldNavKeyDown(e: KeyboardEvent<HTMLElement>) {
  if (e.defaultPrevented || composing(e)) return
  const el = e.target
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return
  const kind = el.dataset.nav
  if (!kind) return
  const plain = !(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)

  if (e.key === 'Enter') {
    if (e.shiftKey && kind === 'text') return // a line break
    e.preventDefault() // never a line break in a one-line field
    if (plain) stepField(el, 1, 'end')
    return
  }

  if (!plain || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
  if (el.selectionStart !== el.selectionEnd) return
  const dir = e.key === 'ArrowDown' ? 1 : -1
  const at = caretLines(el)
  if (dir === 1 ? !at.last : !at.first) return
  // Down lands at the top of the next field, up at the bottom of the last.
  if (stepField(el, dir, dir === 1 ? 'start' : 'end')) e.preventDefault()
}
