/** Apple keyboards: ⌘ and ⌥ instead of Ctrl and Alt. */
export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
