import { useCallback } from 'react'
import ExportPane, { type ExportFormatOption } from '../doc/ExportPane'
import type { Runsheet } from '../../lib/runsheet'
import {
  buildRunsheetExport,
  layoutRunsheetExport,
  runsheetZipName,
  type RunsheetExportFormat,
} from '../../lib/runsheet-export'

const FORMATS: ExportFormatOption<RunsheetExportFormat>[] = [
  {
    value: 'pdf',
    label: 'PDF · A4 landscape',
    detail: 'Landscape A4 at 300 DPI, lossless. Prints sharp. In WhatsApp, send it as a document.',
  },
  {
    value: 'a4',
    label: 'Image · A4 landscape',
    detail: 'One 3509 × 2481 PNG per page, the same as the printed sheet.',
  },
]

/** The runsheet's export: the shared pane, its controls beside the landscape pages. */
export default function RunsheetExport({ runsheet, visible }: { runsheet: Runsheet; visible: boolean }) {
  // Laid out again only when the runsheet changes.
  const layout = useCallback(() => layoutRunsheetExport(runsheet), [runsheet])
  const build = useCallback((format: RunsheetExportFormat) => buildRunsheetExport(runsheet, format), [runsheet])

  return (
    <ExportPane
      split
      formats={FORMATS}
      storageKey="tamil-bible-runsheet-export-format"
      layout={layout}
      build={build}
      zipName={(format) => runsheetZipName(runsheet, format)}
      shareTitle="Runsheet"
      visible={visible}
      titled
      previewLabel="Runsheet preview"
    >
      <p className="mdpreview__detail">A row is never split across pages unless it’s taller than a page; the column heads repeat on each page.</p>
    </ExportPane>
  )
}
