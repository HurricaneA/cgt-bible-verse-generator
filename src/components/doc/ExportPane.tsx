import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconDownload, IconShare } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Segmented, Skeleton } from '../../ui/controls'
import { useToast } from '../../ui/Toast'
import { canShareFiles, downloadFiles } from '../../lib/doc-file'
import type { SheetLayout } from '../../lib/render-text'

export interface ExportFormatOption<F extends string> {
  value: F
  label: string
  /** One line under the choice: what the file is, and how to send it. */
  detail: string
  /** The download button's noun, "Download PDF". Default: 'PDF' for 'pdf', else 'image'. */
  noun?: string
  /** The preview's widest page on screen in CSS px, so a phone image stays phone-sized. */
  previewMax?: number
}

/** Content for a slot: as it is, or made for the chosen format. */
type Slot<F extends string> = ReactNode | ((format: F) => ReactNode)

export interface ExportPaneProps<F extends string> {
  formats: ExportFormatOption<F>[]
  /** Where the format last chosen is remembered (localStorage). */
  storageKey: string
  /**
   * The pages to preview in a format. Pass a memoised function: a new one
   * means the document changed, and the preview is drawn again.
   */
  layout: (format: F) => Promise<SheetLayout>
  /** Told of each layout the preview shows, never one that a newer has overtaken. */
  onLayout?: (sheet: SheetLayout) => void
  /**
   * The files Download and Share send. Memoised the same way: the files are
   * built once and kept until this function or the format changes.
   */
  build: (format: F) => Promise<File[]>
  /** The ZIP's name when a format makes several files. */
  zipName: (format: F) => string
  /** The share sheet's title. */
  shareTitle: string
  /** False while hidden behind another view (the Edit view on a phone): skip the rendering. */
  visible: boolean
  /** Show its heading; off when the pane's tab already names it. */
  titled: boolean
  /** The preview's accessible name when it's a single page. */
  previewLabel?: string
  /** Another choice above the format: the runsheet's page, landscape or portrait. */
  choice?: ReactNode
  /** More buttons in the actions row, after Download and Share. */
  actions?: Slot<F>
  /** Between the actions and the preview: options such as the checklist's chord sheets. */
  children?: Slot<F>
  /**
   * Controls in a column beside the pages, for a pane as wide as the window
   * (the runsheet's pages); otherwise one column, pages under them.
   */
  split?: boolean
}

const fill = <F extends string>(slot: Slot<F> | undefined, format: F) =>
  typeof slot === 'function' ? slot(format) : slot

/**
 * A document's export: choose a format, see the real pages, then download or
 * share them. The preview is drawn by the same renderer as the files, at
 * screen resolution, so what's seen is what's sent.
 */
export default function ExportPane<F extends string>({
  formats,
  storageKey,
  layout,
  onLayout,
  build,
  zipName: zipNameFor,
  shareTitle,
  visible,
  titled,
  previewLabel = 'Preview',
  choice,
  actions,
  children,
  split = false,
}: ExportPaneProps<F>) {
  const toast = useToast()
  const [format, setFormat] = useState<F>(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      const known = formats.find((f) => f.value === saved)
      if (known) return known.value
    } catch {
      /* storage blocked */
    }
    return formats[0].value
  })
  const [pages, setPages] = useState(0)
  const [busy, setBusy] = useState<'share' | 'download' | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const prepared = useRef<{ build: ExportPaneProps<F>['build']; format: F; files: File[] } | null>(null)
  const [shareable] = useState(() => canShareFiles())
  const option = formats.find((f) => f.value === format) ?? formats[0]

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, format)
    } catch {
      /* ignore */
    }
  }, [storageKey, format])

  // Live preview: the real renderer at screen resolution, debounced while typing.
  useEffect(() => {
    if (!visible) return
    let cancelled = false
    const t = setTimeout(async () => {
      const stage = stageRef.current
      if (!stage) return
      const sheet = await layout(format)
      if (cancelled) return
      const width = Math.min(stage.clientWidth, option.previewMax ?? 9999)
      const scale = (width / sheet.pageSize(0).width) * Math.min(window.devicePixelRatio || 1, 2)
      const canvases = Array.from({ length: sheet.pageCount }, (_, i) => {
        const c = sheet.paint(i, scale)
        c.className = 'mdpreview__page'
        if (option.previewMax) c.style.maxWidth = `${option.previewMax}px`
        c.setAttribute('role', 'img')
        c.setAttribute('aria-label', sheet.pageCount > 1 ? `Page ${i + 1} of ${sheet.pageCount}` : previewLabel)
        return c
      })
      stage.replaceChildren(...canvases)
      setPages(sheet.pageCount)
      onLayout?.(sheet)
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [layout, format, visible]) // eslint-disable-line react-hooks/exhaustive-deps

  async function files(): Promise<File[]> {
    const p = prepared.current
    if (p && p.build === build && p.format === format) return p.files
    const built = await build(format)
    prepared.current = { build, format, files: built }
    return built
  }

  const zipName = zipNameFor(format)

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
      await navigator.share({ files: f, title: shareTitle })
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

  const busyLabel = 'Preparing…'
  const noun = option.noun ?? (option.value === 'pdf' ? 'PDF' : 'image')

  const head = (
    <div className="mdpreview__head">
      <h2 className={titled ? 'mdpreview__title' : 'visually-hidden'}>Preview and export</h2>
      {choice}
      <Segmented label="Export format" value={format} onChange={setFormat} options={formats} size="sm" />
      <p className="mdpreview__detail">{option.detail}</p>
    </div>
  )

  // What to do with it, above the page: Export in the file bar lands here.
  const buttons = (
    <div className="mdpreview__actions">
      <Button
        variant="primary"
        loading={busy === 'download'}
        disabled={!!busy}
        leftSection={<IconDownload size={16} aria-hidden="true" />}
        onClick={onDownload}
      >
        {busy === 'download' ? busyLabel : `Download ${noun}`}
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
      {fill(actions, format)}
    </div>
  )

  const stage = (
    <div className="mdpreview__stage" data-format={format}>
      {/* Canvases are mounted imperatively, so this div has no React children. */}
      {pages === 0 && <Skeleton height="24rem" />}
      <div ref={stageRef} className="mdpreview__pages" />
      {pages > 1 && <p className="mdpreview__count">{pages} pages</p>}
    </div>
  )

  const note = (
    <p className="mdpreview__note">
      PDFs and images also keep an editable copy, so they open here again. WhatsApp strips it
      from images sent as photos.
    </p>
  )

  if (split) {
    return (
      <div className="mdpreview mdpreview--split">
        <div className="mdpreview__controls">
          {head}
          {buttons}
          {fill(children, format)}
          {note}
        </div>
        {stage}
      </div>
    )
  }

  return (
    <div className="mdpreview">
      {head}
      {buttons}
      {fill(children, format)}
      {stage}
      {note}
    </div>
  )
}
