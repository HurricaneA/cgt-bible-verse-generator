export type Tool = 'images' | 'converter' | 'checklist' | 'runsheet'
export type Page = 'home' | Tool

// Every page has an address, so an MD can bookmark …/#checklist on their
// phone. The bare address is the home screen.
export const HASH: Record<Page, string> = {
  home: '',
  images: '#images',
  converter: '#converter',
  checklist: '#checklist',
  runsheet: '#runsheet',
}

export function pageFromHash(): Page {
  const hash = window.location.hash
  return (Object.keys(HASH) as Page[]).find((p) => HASH[p] && HASH[p] === hash) ?? 'home'
}

/** The address of a page, for an href or history entry. */
export function pageUrl(page: Page): string {
  return HASH[page] || window.location.pathname + window.location.search
}
