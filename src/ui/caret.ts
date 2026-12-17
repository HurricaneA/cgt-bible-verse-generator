// What a mirror needs to wrap text exactly as the field does.
const COPY = [
  'box-sizing',
  'width',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-top-style',
  'border-right-style',
  'border-bottom-style',
  'border-left-style',
  'font-family',
  'font-size',
  'font-style',
  'font-variant',
  'font-weight',
  'font-stretch',
  'font-feature-settings',
  'font-variation-settings',
  'font-kerning',
  'line-height',
  'letter-spacing',
  'word-spacing',
  'text-indent',
  'text-transform',
  'tab-size',
  'white-space',
  'word-break',
  'overflow-wrap',
  'direction',
]

/**
 * Whether the caret sits on the first and/or the last *visual* line of a
 * field, soft wraps included, which is when ↑/↓ have nowhere left to go inside
 * it. An input is one line, so both. A textarea is measured with a hidden
 * mirror: the caret's line is where the text after it starts.
 */
export function caretLines(el: HTMLInputElement | HTMLTextAreaElement) {
  if (!(el instanceof HTMLTextAreaElement)) return { first: true, last: true }

  const cs = getComputedStyle(el)
  const mirror = document.createElement('div')
  for (const p of COPY) mirror.style.setProperty(p, cs.getPropertyValue(p))
  Object.assign(mirror.style, {
    position: 'absolute',
    top: '0',
    left: '-9999px',
    visibility: 'hidden',
    height: 'auto',
    overflow: 'hidden',
  })

  const pos = el.selectionStart ?? el.value.length
  const marker = (text: string) => {
    const s = document.createElement('span')
    s.textContent = text
    return s
  }
  const start = marker('​')
  // Holds the rest of the text, so a word split by the caret wraps as one.
  const caret = marker(el.value.slice(pos) || '​')
  const end = marker('​')
  mirror.append(start, el.value.slice(0, pos), caret, end)
  document.body.append(mirror)

  const tolerance = (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3) / 2
  const result = {
    first: caret.offsetTop - start.offsetTop < tolerance,
    last: end.offsetTop - caret.offsetTop < tolerance,
  }
  mirror.remove()
  return result
}
