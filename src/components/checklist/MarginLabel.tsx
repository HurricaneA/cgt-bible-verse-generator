import { useCallback, useLayoutEffect, useRef, useState, type Ref } from 'react'

/**
 * Whether a row's name fits the phone's margin: two lines of small capitals
 * at most, no word wider than the column. Measured on the words the margin
 * shows (see MarginLabel), which keep the margin's width whatever the row
 * does, so the answer never flips the layout that it decides. Elsewhere the
 * margin is wide and the words aren't shown: the last answer stands.
 */
export function useMarginFit(text: string) {
  const ref = useRef<HTMLSpanElement>(null)
  const [above, setAbove] = useState(false)

  const check = useCallback(() => {
    const el = ref.current
    if (!el || !el.offsetWidth) return
    const lh = parseFloat(getComputedStyle(el).lineHeight) || el.offsetHeight
    const lines = Math.round(el.offsetHeight / lh)
    setAbove(el.scrollWidth > el.clientWidth + 1 || lines > 2)
  }, [])

  useLayoutEffect(check, [text, check])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(check)
    ro.observe(el)
    // The face arriving can change how the words break.
    document.fonts?.ready.then(check)
    return () => ro.disconnect()
  }, [check])

  return { ref, above }
}

/**
 * A row's name as the phone's margin shows it: right-aligned small capitals
 * that may take two lines, over the field that edits them (whose own text
 * shows while it has focus). For the eye only: the field is what a screen
 * reader and the keyboard reach.
 */
export function MarginLabel({ text, textRef }: { text: string; textRef: Ref<HTMLSpanElement> }) {
  return (
    <span className="mlabel" aria-hidden="true">
      <span className="mlabel__text" ref={textRef}>
        {text}
      </span>
    </span>
  )
}
