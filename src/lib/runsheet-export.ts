import { longDate } from './checklist'
import { exportPdf, exportPngs } from './doc-file'
import { A4_PT } from './pdf'
import { EXPORT_SCALE } from './render-text'
import type { Runsheet } from './runsheet'
import type { RunsheetColors } from './runsheet-colors'
import { runsheetBase, runsheetCodec } from './runsheet-file'
import { layoutRunsheet, type RunsheetPage } from './runsheet-render'
import { formatTime } from './runsheet-time'

/** One PDF, or an A4 image per page. */
export type RunsheetExportFormat = 'pdf' | 'a4'

const PAGE_PT: Record<RunsheetPage, { width: number; height: number }> = {
  landscape: { width: A4_PT.height, height: A4_PT.width },
  portrait: A4_PT,
}

/** The files' name: portrait says so, so the two don't collide in Downloads. */
const exportBase = (rs: Runsheet, page: RunsheetPage) =>
  page === 'portrait' ? `${runsheetBase(rs)}_portrait` : runsheetBase(rs)

/**
 * The runsheet at 300 DPI, as one PDF or a PNG per page. Each file carries the
 * runsheet itself (runsheet-file.ts), so it opens here again.
 */
export async function buildRunsheetExport(
  rs: Runsheet,
  format: RunsheetExportFormat,
  page: RunsheetPage,
  colors: RunsheetColors,
): Promise<File[]> {
  const layout = await layoutRunsheet(rs, page, colors)
  const scale = EXPORT_SCALE.a4
  const base = exportBase(rs, page)
  if (format === 'pdf') {
    const occasion = rs.title.trim()
    const title = [`${formatTime(rs.service)} service`, longDate(rs.date), occasion, 'Runsheet']
      .filter(Boolean)
      .join(' · ')
    return [await exportPdf(runsheetCodec, rs, layout, scale, { title, base, pageSize: PAGE_PT[page] })]
  }
  return exportPngs(runsheetCodec, rs, layout, scale, { suffix: 'a4', base })
}

/** The ZIP's name when a runsheet makes several images. */
export const runsheetZipName = (rs: Runsheet, format: RunsheetExportFormat, page: RunsheetPage) =>
  `${exportBase(rs, page)}_${format}.zip`
