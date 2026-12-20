import JSZip from 'jszip'
import { layoutChecklist, EXPORT_SCALE, type SheetFormat, type SheetLayout } from './checklist-render'
import { layoutChordSheet, type SheetMeta } from './chordsheet-render'
import { buildPdf } from './pdf'
import { longDate, songNumbers, type Checklist, type Song } from './checklist'
import { checklistPayload, embedInPng } from './checklist-file'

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

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image'))), 'image/png'),
  )

/** Names say what the file is and which Sunday, so a folder of them sorts. */
export function baseName(c: Checklist) {
  return `MD-checklist_${c.date || 'undated'}`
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
  const base = baseName(c)
  const layout = await layoutExport(c, format === 'phone' ? 'phone' : 'a4', options)
  const scale = EXPORT_SCALE[layout.format]
  const payload = checklistPayload(c)

  if (format === 'pdf') {
    const title = `MD checklist · ${longDate(c.date)}${c.title.trim() ? ` · ${c.title.trim()}` : ''}`
    const pdf = await buildPdf(layout.pageCount, (i) => layout.paint(i, scale), title, {
      name: `${base}.json`,
      mime: 'application/json',
      description: 'The editable checklist. Open this PDF in the MD checklist to keep editing it.',
      data: payload,
    })
    return [new File([pdf], `${base}.pdf`, { type: 'application/pdf' })]
  }

  const suffix = format === 'phone' ? 'phone' : 'a4'
  const files: File[] = []
  for (let i = 0; i < layout.pageCount; i++) {
    const canvas = layout.paint(i, scale)
    const blob = await embedInPng(await toBlob(canvas), payload)
    canvas.width = 0
    canvas.height = 0
    const page = layout.pageCount > 1 ? `-p${i + 1}` : ''
    files.push(new File([blob], `${base}_${suffix}${page}.png`, { type: 'image/png' }))
  }
  return files
}

export function canShareFiles(files?: File[]): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false
  const probe = files ?? [new File([new Uint8Array([0])], 'probe.pdf', { type: 'application/pdf' })]
  try {
    return navigator.canShare({ files: probe })
  } catch {
    return false
  }
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** One file downloads as itself; several arrive as one ZIP. */
export async function downloadFiles(files: File[], zipName: string) {
  if (files.length === 1) return save(files[0], files[0].name)
  const zip = new JSZip()
  files.forEach((f) => zip.file(f.name, f))
  save(await zip.generateAsync({ type: 'blob' }), zipName)
}
