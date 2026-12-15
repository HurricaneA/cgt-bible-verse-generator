/**
 * One shared polite live region for status that has no visible home of its
 * own, e.g. "Chorus moved to position 3 of 5" after a keyboard reorder.
 */
let region: HTMLElement | null = null
let timer: ReturnType<typeof setTimeout> | undefined

export function announce(message: string) {
  if (typeof document === 'undefined') return
  if (!region) {
    region = document.createElement('div')
    region.className = 'visually-hidden'
    region.setAttribute('role', 'status')
    region.setAttribute('aria-live', 'polite')
    document.body.append(region)
  }
  // Clear first so repeating the same message is still announced.
  region.textContent = ''
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (region) region.textContent = message
  }, 60)
}
