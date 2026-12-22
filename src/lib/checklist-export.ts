import { layoutChecklist } from './checklist-render'
import { EXPORT_SCALE, type SheetFormat, type SheetLayout } from './render-text'
import { layoutChordSheet, type SheetMeta } from './chordsheet-render'
import { longDate, songNumbers, type Checklist, type Song } from './checklist'
import { checklistCodec } from './checklist-file'
import { exportPdf, exportPngs } from './doc-file'

// Shared with every document's export; kept here too for what imports them from here.
export { baseName } from './checklist-file'
export { canShareFiles, downloadFiles } from './doc-file'

export type ExportFormat = 'pdf' | 'a4' | 'phone'

export interface ExportOptions {
  /** Each song's chord sheet after the checklist. On by default. */
  sheets?: boolean
}

/** Songs with a chord sheet, in running order, with what each sheet's title shows. */
export function sheetSongs(c: Checklist): { song: Song; meta: SheetMeta }[] {
  return c.sets.flatMap((set) => {
    const numbers = songNumbers(set)
    return set.items.flatMap((item) =>
      item.kind === 'song' && item.sheet
        ? [{ song: item, meta: { number: numbers.get(item.id), set: set.title.trim(), date: c.date } }]
        : [],
    )
  })
}

/** Several layouts as one run of pages. */
function joinLayouts(format: SheetFormat, layouts: SheetLayout[]): SheetLayout {
  if (layouts.length === 1) return layouts[0]
  const index: [SheetLayout, number][] = layouts.flatMap((l) =>
    Array.from({ length: l.pageCount }, (_, i) => [l, i] as [SheetLayout, number]),
  )
  return {
    format,
    pageCount: index.length,
    pageSize: (i) => index[i][0].pageSize(index[i][1]),
    // One folio across the send: the checklist's pages, then the sheets'.
    paint: (i, scale) => index[i][0].paint(index[i][1], scale, { page: i + 1, total: index.length }),
  }
}

/** What's exported: the checklist's pages, then each chord sheet's, in running order. */
export async function layoutExport(
  c: Checklist,
  format: SheetFormat,
  { sheets = true }: ExportOptions = {},
): Promise<SheetLayout> {
  const checklist = await layoutChecklist(c, format)
  if (!sheets) return checklist
  const songs = sheetSongs(c)
  if (!songs.length) return checklist
  // One at a time: each awaits its fonts, and the widths cache is shared.
  const layouts = [checklist]
  for (const { song, meta } of songs) layouts.push(await layoutChordSheet(song, format, meta))
  return joinLayouts(format, layouts)
}

/**
 * Renders the checklist at full export resolution: A4 at 300 DPI, phone at 3×.
 * Pages are painted and encoded one at a time to keep memory flat on phones.
 *
 * Every file also carries the checklist itself (see checklist-file.ts), so it
 * can be opened here again and edited. Each PNG page carries all of it, so
 * any one page is enough.
 */
export async function buildExport(
  c: Checklist,
  format: ExportFormat,
  options: ExportOptions = {},
): Promise<File[]> {
  const layout = await layoutExport(c, format === 'phone' ? 'phone' : 'a4', options)
  const scale = EXPORT_SCALE[layout.format]

  if (format === 'pdf') {
    const title = `MD checklist · ${longDate(c.date)}${c.title.trim() ? ` · ${c.title.trim()}` : ''}`
    return [await exportPdf(checklistCodec, c, layout, scale, { title })]
  }
  return exportPngs(checklistCodec, c, layout, scale, { suffix: format === 'phone' ? 'phone' : 'a4' })
}
