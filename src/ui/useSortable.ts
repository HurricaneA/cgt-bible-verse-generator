import { useEffect, useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { announce } from './announce'
import { composing } from './fieldNav'

interface Options {
  /** Ids in their current order — the same order as the rendered items. */
  ids: string[]
  onMove: (from: number, to: number) => void
  /** Spoken name of an item, e.g. "Chorus" or "Nandri Baligal". */
  describe: (id: string) => string
}

interface Drag {
  id: string
  from: number
  to: number
  pointerId: number
  startY: number
  startScroll: number
  clientY: number
  els: HTMLElement[]
  tops: number[]
  heights: number[]
  slot: number
  raf: number
}

const EDGE = 96 // px from the viewport edge where auto-scroll starts
const MAX_SPEED = 16 // px per frame at the very edge

/**
 * Reorder a vertical list by dragging a handle (mouse or touch), by pressing
 * ↑/↓ on the handle, or ⌥/Alt+↑/↓ anywhere in the row. During a drag nothing
 * re-renders: the dragged row and its neighbours are moved with transforms,
 * and the order is committed once, on release. The handle needs
 * `touch-action: none`; the rest of the row keeps normal scrolling.
 */
export function useSortable({ ids, onMove, describe }: Options) {
  const items = useRef(new Map<string, HTMLElement>())
  const handles = useRef(new Map<string, HTMLElement>())
  const refCache = useRef(
    new Map<string, { item: (el: HTMLElement | null) => void; handle: (el: HTMLElement | null) => void }>(),
  )
  const focusAfter = useRef<{ el: HTMLElement; sel: [number, number] | null } | null>(null)
  const drag = useRef<Drag | null>(null)
  const latest = useRef({ ids, onMove, describe })
  latest.current = { ids, onMove, describe }

  // A keyed row that React physically moves can lose focus on the way; put it
  // back where it was (a field keeps its caret), and keep the row in view.
  useLayoutEffect(() => {
    const f = focusAfter.current
    if (!f) return
    focusAfter.current = null
    if (!f.el.isConnected) return
    if (document.activeElement !== f.el) {
      f.el.focus({ preventScroll: true })
      if (f.sel) (f.el as HTMLInputElement).setSelectionRange(...f.sel)
    }
    f.el.scrollIntoView({ block: 'nearest' })
  })

  useEffect(() => () => end(false), [])

  function refs(id: string) {
    let r = refCache.current.get(id)
    if (!r) {
      r = {
        item: (el) => (el ? items.current.set(id, el) : items.current.delete(id)),
        handle: (el) => (el ? handles.current.set(id, el) : handles.current.delete(id)),
      }
      refCache.current.set(id, r)
    }
    return r
  }

  function moveBy(id: string, delta: number) {
    const { ids, onMove, describe } = latest.current
    const from = ids.indexOf(id)
    const to = from + delta
    if (from < 0) return
    if (to < 0 || to >= ids.length) {
      announce(`${describe(id)} is already ${to < 0 ? 'first' : 'last'}`)
      return
    }
    // Whatever had focus in the row keeps it: a field, the menu button that
    // chose "Move up", or the handle itself. Otherwise, the handle.
    const active = document.activeElement
    const el =
      active instanceof HTMLElement && items.current.get(id)?.contains(active)
        ? active
        : handles.current.get(id)
    if (el) {
      const field = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      const sel: [number, number] | null =
        field && el.selectionStart !== null ? [el.selectionStart, el.selectionEnd ?? el.selectionStart] : null
      focusAfter.current = { el, sel }
    }
    onMove(from, to)
    announce(`${describe(id)} moved to position ${to + 1} of ${ids.length}`)
  }

  function update() {
    const d = drag.current
    if (!d) return
    const n = d.els.length
    const raw = d.clientY + window.scrollY - (d.startY + d.startScroll)
    // Keep the row inside its own list.
    const min = d.tops[0] - d.tops[d.from]
    const max = d.tops[n - 1] + d.heights[n - 1] - (d.tops[d.from] + d.heights[d.from])
    const dy = Math.max(min, Math.min(max, raw))
    d.els[d.from].style.transform = `translateY(${dy}px)`

    // A neighbour gives way once the dragged row's *leading* edge crosses its
    // midpoint. Comparing centres instead makes a tall row travel much
    // further than the finger expects before anything moves.
    const top = d.tops[d.from] + dy
    const bottom = top + d.heights[d.from]
    const mid = (i: number) => d.tops[i] + d.heights[i] / 2
    let to = d.from
    if (dy > 0) for (let i = d.from + 1; i < n; i++) if (bottom > mid(i)) to = i
    if (dy < 0) for (let i = d.from - 1; i >= 0; i--) if (top < mid(i)) to = i
    d.to = to

    d.els.forEach((el, i) => {
      if (i === d.from) return
      const shift =
        d.from < i && i <= to ? -d.slot : to <= i && i < d.from ? d.slot : 0
      el.style.transform = shift ? `translateY(${shift}px)` : ''
    })
  }

  function tick() {
    const d = drag.current
    if (!d) return
    const y = d.clientY
    const h = window.innerHeight
    let v = 0
    if (y < EDGE) v = -MAX_SPEED * (1 - Math.max(0, y) / EDGE)
    else if (y > h - EDGE) v = MAX_SPEED * (1 - Math.max(0, h - y) / EDGE)
    if (v) {
      window.scrollBy(0, v)
      update()
    }
    d.raf = requestAnimationFrame(tick)
  }

  function start(e: PointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0 || drag.current) return
    const { ids } = latest.current
    const from = ids.indexOf(id)
    const els = ids.map((i) => items.current.get(i))
    if (from < 0 || els.some((el) => !el)) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)

    const scroll = window.scrollY
    const rects = (els as HTMLElement[]).map((el) => el.getBoundingClientRect())
    const tops = rects.map((r) => r.top + scroll)
    const heights = rects.map((r) => r.height)
    const gap = rects.length > 1 ? Math.max(0, tops[1] - tops[0] - heights[0]) : 0
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    drag.current = {
      id,
      from,
      to: from,
      pointerId: e.pointerId,
      startY: e.clientY,
      startScroll: scroll,
      clientY: e.clientY,
      els: els as HTMLElement[],
      tops,
      heights,
      slot: heights[from] + gap,
      raf: 0,
    }
    ;(els as HTMLElement[]).forEach((el, i) => {
      if (i === from) {
        el.dataset.dragging = 'true'
        el.style.transition = 'none'
      } else {
        el.style.transition = reduce ? 'none' : 'transform 180ms cubic-bezier(0.25, 1, 0.5, 1)'
      }
    })
    document.documentElement.dataset.sorting = 'true'
    drag.current.raf = requestAnimationFrame(tick)
  }

  function end(commit: boolean) {
    const d = drag.current
    if (!d) return
    drag.current = null
    cancelAnimationFrame(d.raf)
    delete document.documentElement.dataset.sorting

    const reset = () =>
      d.els.forEach((el) => {
        el.style.transition = 'none'
        el.style.transform = ''
        delete el.dataset.dragging
      })

    if (commit && d.to !== d.from) {
      const { onMove, describe } = latest.current
      // Commit the new order and drop the transforms in the same frame, so
      // the rows never flash back to where they started.
      flushSync(() => onMove(d.from, d.to))
      reset()
      announce(`${describe(d.id)} moved to position ${d.to + 1} of ${d.els.length}`)
    } else {
      reset()
    }
    requestAnimationFrame(() => d.els.forEach((el) => (el.style.transition = '')))
  }

  function itemProps(id: string) {
    return {
      ref: refs(id).item,
      // ⌥/Alt+↑/↓ moves the row being edited, as it moves a line in a code
      // editor. Nested lists: the innermost row takes it. A control that uses
      // the keys itself (a picker opening) has already prevented them.
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.defaultPrevented || composing(e) || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        moveBy(id, e.key === 'ArrowUp' ? -1 : 1)
      },
    }
  }

  function handleProps(id: string) {
    return {
      ref: refs(id).handle,
      onPointerDown: (e: PointerEvent<HTMLElement>) => start(e, id),
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const d = drag.current
        if (!d || d.pointerId !== e.pointerId) return
        d.clientY = e.clientY
        update()
      },
      onPointerUp: () => end(true),
      onPointerCancel: () => end(false),
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        moveBy(id, e.key === 'ArrowUp' ? -1 : 1)
      },
    }
  }

  return { itemProps, handleProps, moveBy }
}
