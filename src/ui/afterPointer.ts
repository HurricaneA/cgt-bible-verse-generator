/**
 * Runs `fn` once the pointer that is down now comes up and its click has
 * landed, or straight away when no pointer is down.
 *
 * For layout that shrinks on blur: a press on a button below a row that
 * folds as it loses focus would otherwise move the button before the
 * release, and the click would miss it.
 */
let down = false
let waiting: (() => void)[] = []

function release() {
  down = false
  const run = waiting
  waiting = []
  // After the click, which the browser sends in the same task as the release.
  if (run.length) setTimeout(() => run.forEach((f) => f()))
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => (down = true), true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
}

export function afterPointer(fn: () => void) {
  if (down) waiting.push(fn)
  else fn()
}
