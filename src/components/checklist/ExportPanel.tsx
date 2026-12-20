import { useEffect, useRef, useState } from 'react'
import { IconBrandWhatsapp, IconDownload, IconShare } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Checkbox, Segmented, Skeleton } from '../../ui/controls'
import { useToast } from '../../ui/Toast'
import {
  baseName,
  buildExport,
  canShareFiles,
  downloadFiles,
  layoutExport,
  sheetSongs,
  type ExportFormat,
} from '../../lib/checklist-export'
import { checklistToText } from '../../lib/checklist-text'
import type { Checklist } from '../../lib/checklist'

const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: 'pdf', label: 'PDF · A4' },
  { value: 'a4', label: 'Image · A4' },
  { value: 'phone', label: 'Image · Phone' },
]

const DETAIL: Record<ExportFormat, string> = {
  pdf: 'A4 at 300 DPI, lossless. Prints sharp. In WhatsApp, send it as a document.',
  a4: 'One 2481 × 3508 PNG per page, the same as the printed sheet.',
  phone: 'A 1200 px wide PNG, readable on a phone without zooming. In WhatsApp, turn on HD so it isn’t compressed.',
}

const FORMAT_KEY = 'tamil-bible-md-export-format'
const SHEETS_KEY = 'tamil-bible-md-export-sheets'

interface Props {
  checklist: Checklist
  /** False while hidden behind the Edit view on a phone: skip the rendering. */
  visible: boolean
  /** Show its heading; off when the pane's tab already names it. */
  titled: boolean
}

export default function ExportPanel({ checklist, visible, titled }: Props) {
  const toast = useToast()
  const [format, setFormat] = useState<ExportFormat>(() => {
    try {
      const saved = localStorage.getItem(FORMAT_KEY)
      if (saved === 'a4' || saved === 'phone' || saved === 'pdf') return saved
    } catch {
      /* storage blocked */
    }
    return 'pdf'
  })
  // Chord sheets follow the checklist unless the MD turned them off.
  const [withSheets, setWithSheets] = useState(() => {
    try {
      return localStorage.getItem(SHEETS_KEY) !== 'off'
    } catch {
      return true
    }
  })
  const [pages, setPages] = useState(0)
  const [busy, setBusy] = useState<'share' | 'download' | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const prepared = useRef<{
    checklist: Checklist
    format: ExportFormat
    sheets: boolean
    files: File[]
  } | null>(null)
  const [shareable] = useState(() => canShareFiles())
  const sheetCount = sheetSongs(checklist).length
  const sheets = withSheets && sheetCount > 0

  useEffect(() => {
    try {
      localStorage.setItem(FORMAT_KEY, format)
      localStorage.setItem(SHEETS_KEY, withSheets ? 'on' : 'off')
    } catch {
      /* ignore */
    }
  }, [format, withSheets])

  // Live preview: the real renderer at screen resolution, debounced while typing.
  useEffect(() => {
    if (!visible) return
    let cancelled = false
    const t = setTimeout(async () => {
      const stage = stageRef.current
      if (!stage) return
      const layout = await layoutExport(checklist, format === 'phone' ? 'phone' : 'a4', { sheets })
      if (cancelled) return
      const width = Math.min(stage.clientWidth, format === 'phone' ? 420 : 9999)
      const scale = (width / layout.pageSize(0).width) * Math.min(window.devicePixelRatio || 1, 2)
      const canvases = Array.from({ length: layout.pageCount }, (_, i) => {
        const c = layout.paint(i, scale)
        c.className = 'mdpreview__page'
        c.setAttribute('role', 'img')
        c.setAttribute(
          'aria-label',
          layout.pageCount > 1 ? `Page ${i + 1} of ${layout.pageCount}` : 'Checklist preview',
        )
        return c
      })
      stage.replaceChildren(...canvases)
      setPages(layout.pageCount)
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [checklist, format, sheets, visible])

  async function files(): Promise<File[]> {
    const p = prepared.current
    if (p && p.checklist === checklist && p.format === format && p.sheets === sheets) return p.files
    const built = await buildExport(checklist, format, { sheets })
    prepared.current = { checklist, format, sheets, files: built }
    return built
  }

  const zipName = `${baseName(checklist)}_${format}.zip`

  async function onDownload() {
    setBusy('download')
    try {
      const f = await files()
      await downloadFiles(f, zipName)
      toast('success', f.length === 1 ? `Saved ${f[0].name}` : `Saved ${f.length} pages as ${zipName}`)
    } catch {
      toast('error', 'Couldn’t create the file. Try again, or try another format.')
    } finally {
      setBusy(null)
    }
  }

  async function onShare() {
    setBusy('share')
    try {
      const f = await files()
      if (!canShareFiles(f)) {
        await downloadFiles(f, zipName)
        toast('success', `Saved ${f.length === 1 ? f[0].name : zipName}`)
        return
      }
      await navigator.share({ files: f, title: 'MD checklist' })
    } catch (e) {
      const name = (e as DOMException)?.name
      if (name === 'AbortError') return // closed the share sheet
      if (name === 'NotAllowedError') {
        // Rendering took long enough for the tap to expire; the file is cached.
        toast('info', 'Your file is ready. Tap Share again to send it.')
        return
      }
      toast('error', 'Couldn’t share the file. Use Download instead.')
    } finally {
      setBusy(null)
    }
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(checklistToText(checklist))
      toast('success', 'Copied. Paste it into the band’s WhatsApp group.')
    } catch {
      toast('error', 'Your browser blocked the copy. Try again, or use Share.')
    }
  }

  const busyLabel = 'Preparing…'

  return (
    <div className="mdpreview">
      <div className="mdpreview__head">
        <h2 className={titled ? 'mdpreview__title' : 'visually-hidden'}>Preview and export</h2>
        <Segmented label="Export format" value={format} onChange={setFormat} options={FORMATS} size="sm" />
        <p className="mdpreview__detail">{DETAIL[format]}</p>
      </div>

      {/* What to do with it, above the page: Export in the file bar lands here. */}
      <div className="mdpreview__actions">
        <Button
          variant="primary"
          loading={busy === 'download'}
          disabled={!!busy}
          leftSection={<IconDownload size={16} aria-hidden="true" />}
          onClick={onDownload}
        >
          {busy === 'download' ? busyLabel : `Download ${format === 'pdf' ? 'PDF' : 'image'}`}
        </Button>
        {shareable && (
          <Button
            loading={busy === 'share'}
            disabled={!!busy}
            leftSection={<IconShare size={16} aria-hidden="true" />}
            onClick={onShare}
          >
            {busy === 'share' ? busyLabel : 'Share…'}
          </Button>
        )}
        <Button
          variant="ghost"
          leftSection={<IconBrandWhatsapp size={16} aria-hidden="true" />}
          onClick={onCopy}
        >
          Copy as WhatsApp text
        </Button>
      </div>

      {sheetCount > 0 && (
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
      )}

      <div className="mdpreview__stage" data-format={format}>
        {/* Canvases are mounted imperatively, so this div has no React children. */}
        {pages === 0 && <Skeleton height="24rem" />}
        <div ref={stageRef} className="mdpreview__pages" />
        {pages > 1 && <p className="mdpreview__count">{pages} pages</p>}
      </div>

      <p className="mdpreview__note">
        PDFs and images also keep an editable copy, so they open here again. WhatsApp strips it
        from images sent as photos.
      </p>
    </div>
  )
}
