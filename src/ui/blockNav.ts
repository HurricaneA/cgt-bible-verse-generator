import type { KeyboardEvent } from 'react'
import { composing, focusField, navScope, type NavField } from './fieldNav'

/*
 * Selecting whole blocks from the keyboard, as layers are selected in a design
 * tool. A block is an element with data-block="<level>" and tabIndex -1;
 * selected means focused, and the focus ring shows it.
 *   Esc     in a field: select the block around it. On a block: its parent.
 *   Enter   go in: a container selects its first child block; otherwise the
 *           block's own field ([data-block-edit]) takes the caret.
 *   ↑ ↓     the block before/after at the same level; Home/End the first/last.
 *   Delete  (handled by each block, which knows how to remove itself)
 *   ⌥↑ ⌥↓   (handled by each block's sortable list) move it.
 * From a button among the blocks ("Add a set", "Add part"…), ↑/↓ select the
 * block above or below it, so the arrows never dead-end on a button.
 */

const BLOCK = '[data-block]'

const visible = (el: Element) => el.getClientRects().length > 0

export function selectBlock(el: HTMLElement) {
  el.focus({ preventScroll: true })
  // A block taller than the screen (a whole set) shows from its top.
  const tall = el.getBoundingClientRect().height > window.innerHeight * 0.7
  el.scrollIntoView({ block: tall ? 'start' : 'nearest' })
}

export function parentBlock(block: Element): HTMLElement | null {
  return block.parentElement?.closest<HTMLElement>(BLOCK) ?? null
}

/** The blocks directly inside `container` (not inside another block in it). */
export function childBlocks(container: Element): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(BLOCK)).filter((b) => {
    const p = parentBlock(b)
    return visible(b) && (!p || p === container || !container.contains(p))
  })
}

/** The block's siblings at its own level, itself included, in order. */
function siblings(block: HTMLElement): HTMLElement[] {
  const parent = parentBlock(block)
  return parent ? childBlocks(parent) : childBlocks(navScope(block) as Element)
}

/**
 * Where selection goes once `block` is removed: the next sibling, else the
 * one before, else its parent.
 */
export function afterRemoval(block: HTMLElement): HTMLElement | null {
  const list = siblings(block)
  const i = list.indexOf(block)
  return list[i + 1] ?? list[i - 1] ?? parentBlock(block)
}

/** Every visible block at a level, across parents, in page order. */
function level(block: HTMLElement): HTMLElement[] {
  const scope = navScope(block)
  return Array.from(scope.querySelectorAll<HTMLElement>(`[data-block="${block.dataset.block}"]`)).filter(
    visible,
  )
}

/** The nearest block above (-1) or below (1) a non-block element. */
function adjacentBlock(from: Element, dir: 1 | -1): HTMLElement | null {
  const scope = navScope(from)
  let node: Element | null = from
  while (node && node !== scope) {
    let sib = dir < 0 ? node.previousElementSibling : node.nextElementSibling
    while (sib) {
      const found = sib.matches(BLOCK) ? (visible(sib) ? [sib as HTMLElement] : []) : childBlocks(sib)
      if (found.length) return dir < 0 ? found[found.length - 1] : found[0]
      sib = dir < 0 ? sib.previousElementSibling : sib.nextElementSibling
    }
    node = node.parentElement
    // Going up out of a block's own controls lands on that block.
    if (dir < 0 && node?.matches(BLOCK)) return node as HTMLElement
  }
  return null
}

/** Enter on a selected block. */
function enter(block: HTMLElement) {
  const first = block.dataset.block === 'set' ? childBlocks(block)[0] : undefined
  if (first) return selectBlock(first)
  const field = block.querySelector<NavField>('[data-block-edit]')
  if (field) focusField(field, 'end')
}

export function blockKeyDown(e: KeyboardEvent<HTMLElement>) {
  if (e.defaultPrevented || composing(e)) return
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  const t = e.target as HTMLElement
  const isBlock = t.matches(BLOCK)

  if (e.key === 'Escape') {
    // Open lists, menus and trays have already taken their Esc.
    const target = isBlock ? parentBlock(t) : t.closest<HTMLElement>(BLOCK)
    if (target) {
      e.preventDefault()
      selectBlock(target)
    }
    return
  }

  if (isBlock) {
    let next: HTMLElement | undefined
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const list = level(t)
      next = list[list.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1)]
    } else if (e.key === 'Home' || e.key === 'End') {
      const list = level(t)
      next = e.key === 'Home' ? list[0] : list[list.length - 1]
    } else if (e.key === 'Enter') {
      e.preventDefault()
      return enter(t)
    } else return
    e.preventDefault() // at the ends the selection just stays put
    if (next) selectBlock(next)
    return
  }

  // A plain button among the blocks. Menu buttons, grips, pickers and radios
  // use the arrows themselves and have already taken them.
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && t instanceof HTMLButtonElement) {
    if (!t.closest(BLOCK) && !t.hasAttribute('data-block-nav')) return
    const next = adjacentBlock(t, e.key === 'ArrowDown' ? 1 : -1)
    if (next) {
      e.preventDefault()
      selectBlock(next)
    }
  }
}

/** Delete or Backspace on the selected block itself. */
export function isRemoveKey(e: KeyboardEvent<HTMLElement>) {
  return (
    e.target === e.currentTarget &&
    !e.defaultPrevented &&
    (e.key === 'Delete' || e.key === 'Backspace') &&
    !(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
  )
}
