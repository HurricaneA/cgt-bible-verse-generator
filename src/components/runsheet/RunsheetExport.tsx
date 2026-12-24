import { useCallback, useEffect, useState } from 'react'
import { Segmented } from '../../ui/controls'
import ExportPane, { type ExportFormatOption } from '../doc/ExportPane'
import type { SheetLayout } from '../../lib/render-text'
import type { Runsheet } from '../../lib/runsheet'
import { buildRunsheetExport, runsheetZipName, type RunsheetExportFormat } from '../../lib/runsheet-export'
import { layoutRunsheet, type RunsheetPage } from '../../lib/runsheet-render'
import { useSheetColors } from './SheetColors'

const PAGES: { value: RunsheetPage; label: string }[] = [
  { value: 'landscape', label: 'Landscape' },
  { value: 'portrait', label: 'Portrait' },
]

const FORMATS: Record<RunsheetPage, ExportFormatOption<RunsheetExportFormat>[]> = {
  landscape: [
    {
      value: 'pdf',
      label: 'PDF',
      detail: 'Landscape A4 at 300 DPI, lossless. Prints sharp. In WhatsApp, send it as a document.',
    },
    {
      value: 'a4',
      label: 'Image',
      detail: 'One 3509 × 2481 PNG per page, the same as the printed sheet.',
    },
  ],
  // Shown no larger than the paper, so a page is mostly on the screen at once.
  portrait: [
    {
      value: 'pdf',
      label: 'PDF',
      detail: 'Portrait A4 at 300 DPI, lossless. Prints sharp. In WhatsApp, send it as a document.',
      previewMax: 794,
    },
    {
      value: 'a4',
      label: 'Image',
      detail: 'One 2481 × 3509 PNG per page, the same as the printed sheet.',
      previewMax: 794,
    },
  ],
}

const PAGE_KEY = 'tamil-bible-runsheet-export-page'

/** What portrait did to get the runsheet on one page, or that it couldn't. */
function fitMessage({ pageCount, textScale = 1 }: SheetLayout): string {
  if (pageCount > 1) return `Too long for one page, so it runs to ${pageCount} at full size.`
  if (textScale === 1) return 'Fits on one page.'
  return `Fits on one page, with the text at ${Math.round(textScale * 100)}%.`
}

/** The runsheet's export: the shared pane, its controls beside the pages, and a choice of page. */
export default function RunsheetExport({ runsheet, visible }: { runsheet: Runsheet; visible: boolean }) {
  const { colors } = useSheetColors()
  const [page, setPage] = useState<RunsheetPage>(() => {
    try {
      return localStorage.getItem(PAGE_KEY) === 'portrait' ? 'portrait' : 'landscape'
    } catch {
      return 'landscape' // storage blocked
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(PAGE_KEY, page)
    } catch {
      /* ignore */
    }
  }, [page])

  // Drawn and built again only when the runsheet, the page or the colours change.
  const layout = useCallback(() => layoutRunsheet(runsheet, page, colors), [runsheet, page, colors])
  const build = useCallback(
    (format: RunsheetExportFormat) => buildRunsheetExport(runsheet, format, page, colors),
    [runsheet, page, colors],
  )
  // The pages on show, and what they're of: another runsheet's say nothing
  // about how this one fits. Its colours don't change that.
  const [shown, setShown] = useState<{ sheet: SheetLayout; runsheet: Runsheet; page: RunsheetPage } | null>(null)
  const sheet = shown?.runsheet === runsheet && shown.page === page ? shown.sheet : null

  return (
    <ExportPane
      split
      choice={<Segmented label="Page" value={page} onChange={setPage} options={PAGES} size="sm" />}
      formats={FORMATS[page]}
      storageKey="tamil-bible-runsheet-export-format"
      layout={layout}
      onLayout={(sheet) => setShown({ sheet, runsheet, page })}
      build={build}
      zipName={(format) => runsheetZipName(runsheet, format, page)}
      shareTitle="Runsheet"
      visible={visible}
      titled
      previewLabel="Runsheet preview"
    >
      {page === 'portrait' && (
        // Its line is kept while the page is laid out, so nothing below it moves.
        <p className="mdpreview__detail" role="status">
          {sheet ? fitMessage(sheet) : '\u00a0'}
        </p>
      )}
      <p className="mdpreview__detail">A row is never split across pages unless it’s taller than a page; the column heads repeat on each page.</p>
    </ExportPane>
  )
}
