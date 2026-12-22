import { longDate } from './checklist'
import { exportPdf, exportPngs } from './doc-file'
import { EXPORT_SCALE, type SheetLayout } from './render-text'
import type { Runsheet } from './runsheet'
import { runsheetBase, runsheetCodec } from './runsheet-file'
import { LANDSCAPE_PT, layoutRunsheet } from './runsheet-render'
import { formatTime } from './runsheet-time'

/** PDF · A4 landscape, or Image · A4 landscape. */
export type RunsheetExportFormat = 'pdf' | 'a4'

/** The pages, as the preview shows them and the files carry them. */
export const layoutRunsheetExport = (rs: Runsheet): Promise<SheetLayout> => layoutRunsheet(rs)

/**
 * The runsheet at 300 DPI, as one landscape PDF or a PNG per page. Each file
 * carries the runsheet itself (runsheet-file.ts), so it opens here again.
 */
export async function buildRunsheetExport(rs: Runsheet, format: RunsheetExportFormat): Promise<File[]> {
  const layout = await layoutRunsheet(rs)
  const scale = EXPORT_SCALE.a4
  if (format === 'pdf') {
    const occasion = rs.title.trim()
    const title = [`${formatTime(rs.service)} service`, longDate(rs.date), occasion, 'Runsheet']
      .filter(Boolean)
      .join(' · ')
    return [await exportPdf(runsheetCodec, rs, layout, scale, { title, pageSize: LANDSCAPE_PT })]
  }
  return exportPngs(runsheetCodec, rs, layout, scale, { suffix: 'a4' })
}

/** The ZIP's name when a runsheet makes several images. */
export const runsheetZipName = (rs: Runsheet, format: RunsheetExportFormat) => `${runsheetBase(rs)}_${format}.zip`
