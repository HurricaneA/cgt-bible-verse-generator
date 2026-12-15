import JSZip from 'jszip'
import { layoutChecklist, EXPORT_SCALE } from './checklist-render'
import { buildPdf } from './pdf'
import { longDate, type Checklist } from './checklist'

export type ExportFormat = 'pdf' | 'a4' | 'phone'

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
 */
export async function buildExport(c: Checklist, format: ExportFormat): Promise<File[]> {
  const base = baseName(c)
  const layout = await layoutChecklist(c, format === 'phone' ? 'phone' : 'a4')
  const scale = EXPORT_SCALE[layout.format]

  if (format === 'pdf') {
    const title = `MD checklist · ${longDate(c.date)}${c.title.trim() ? ` · ${c.title.trim()}` : ''}`
    const pdf = await buildPdf(layout.pageCount, (i) => layout.paint(i, scale), title)
    return [new File([pdf], `${base}.pdf`, { type: 'application/pdf' })]
  }

  const suffix = format === 'phone' ? 'phone' : 'a4'
  const files: File[] = []
  for (let i = 0; i < layout.pageCount; i++) {
    const canvas = layout.paint(i, scale)
    const blob = await toBlob(canvas)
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
