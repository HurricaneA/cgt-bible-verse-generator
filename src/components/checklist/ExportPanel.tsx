import { useCallback, useEffect, useState } from 'react'
import { IconBrandWhatsapp } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Checkbox } from '../../ui/controls'
import { useToast } from '../../ui/Toast'
import ExportPane, { type ExportFormatOption } from '../doc/ExportPane'
import { baseName, buildExport, layoutExport, sheetSongs, type ExportFormat } from '../../lib/checklist-export'
import { checklistToText } from '../../lib/checklist-text'
import type { Checklist } from '../../lib/checklist'

const FORMATS: ExportFormatOption<ExportFormat>[] = [
  {
    value: 'pdf',
    label: 'PDF · A4',
    detail: 'A4 at 300 DPI, lossless. Prints sharp. In WhatsApp, send it as a document.',
  },
  {
    value: 'a4',
    label: 'Image · A4',
    detail: 'One 2481 × 3508 PNG per page, the same as the printed sheet.',
  },
  {
    value: 'phone',
    label: 'Image · Phone',
    detail:
      'A 1200 px wide PNG, readable on a phone without zooming. In WhatsApp, turn on HD so it isn’t compressed.',
    previewMax: 420,
  },
]

const FORMAT_KEY = 'tamil-bible-md-export-format'
const SHEETS_KEY = 'tamil-bible-md-export-sheets'

interface Props {
  checklist: Checklist
  /** False while hidden behind the Edit view on a phone: skip the rendering. */
  visible: boolean
  /** Show its heading; off when the pane's tab already names it. */
  titled: boolean
}

/** The checklist's export: the shared pane, plus its chord sheets and the WhatsApp text. */
export default function ExportPanel({ checklist, visible, titled }: Props) {
  const toast = useToast()
  // Chord sheets follow the checklist unless the MD turned them off.
  const [withSheets, setWithSheets] = useState(() => {
    try {
      return localStorage.getItem(SHEETS_KEY) !== 'off'
    } catch {
      return true
    }
  })
  const sheetCount = sheetSongs(checklist).length
  const sheets = withSheets && sheetCount > 0

  useEffect(() => {
    try {
      localStorage.setItem(SHEETS_KEY, withSheets ? 'on' : 'off')
    } catch {
      /* ignore */
    }
  }, [withSheets])

  const layout = useCallback(
    (format: ExportFormat) => layoutExport(checklist, format === 'phone' ? 'phone' : 'a4', { sheets }),
    [checklist, sheets],
  )
  const build = useCallback(
    (format: ExportFormat) => buildExport(checklist, format, { sheets }),
    [checklist, sheets],
  )

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(checklistToText(checklist))
      toast('success', 'Copied. Paste it into the band’s WhatsApp group.')
    } catch {
      toast('error', 'Your browser blocked the copy. Try again, or use Share.')
    }
  }

  return (
    <ExportPane
      formats={FORMATS}
      storageKey={FORMAT_KEY}
      layout={layout}
      build={build}
      zipName={(format) => `${baseName(checklist)}_${format}.zip`}
      shareTitle="MD checklist"
      visible={visible}
      titled={titled}
      previewLabel="Checklist preview"
      actions={
        <Button variant="ghost" leftSection={<IconBrandWhatsapp size={16} aria-hidden="true" />} onClick={onCopy}>
          Copy as WhatsApp text
        </Button>
      }
    >
      {(format) =>
        sheetCount > 0 && (
          <div className="mdpreview__include">
            <Checkbox checked={withSheets} onChange={setWithSheets}>
              {sheetCount === 1 ? 'Include the chord sheet' : `Include the ${sheetCount} chord sheets`}
            </Checkbox>
            <span className="mdpreview__detail">
              {withSheets
                ? `After the checklist, in each song’s key${format === 'phone' ? ', one image each' : ''}.`
                : 'Left out. The file still keeps them, so they open here again.'}
            </span>
          </div>
        )
      }
    </ExportPane>
  )
}
