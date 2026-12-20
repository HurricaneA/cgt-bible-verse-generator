import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Dispatch } from 'react'
import { IconAlertTriangle } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Combobox } from '../../ui/Combobox'
import { AutoTextarea, Segmented, Skeleton } from '../../ui/controls'
import { isTamil, songNumbers, type Action, type Checklist, type Song } from '../../lib/checklist'
import {
  editorLineRuns,
  editorTextToSheet,
  sameSheet,
  sectionIndexAt,
  sectionRanges,
  sheetToEditorText,
} from '../../lib/chordsheet'
import type { ActiveSection } from './sheetContext'
import { layoutChordSheet } from '../../lib/chordsheet-render'

interface Props {
  checklist: Checklist
  dispatch: Dispatch<Action>
  /** The song shown; falls back to the first song with a sheet. */
  songId: string | null
  onSongChange: (songId: string) => void
  /** False while hidden: skip the rendering. */
  visible: boolean
  /** The section being worked on: marked in the Markdown, and set from its caret. */
  active: ActiveSection | null
  onActive: (songId: string, sectionId: string, from: 'md') => void
}

type SheetView = 'markdown' | 'sheet'

const VIEWS: { value: SheetView; label: string }[] = [
  { value: 'markdown', label: 'Markdown' },
  { value: 'sheet', label: 'Sheet' },
]

const VIEW_KEY = 'tamil-bible-md-sheet-view'

/** The view the MD last chose, kept for next time. */
function useSheetView() {
  const [view, setView] = useState<SheetView>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === 'sheet' ? 'sheet' : 'markdown'
    } catch {
      return 'markdown'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view)
    } catch {
      /* storage blocked */
    }
  }, [view])
  return [view, setView] as const
}

/** Every song with a chord sheet, in running order, with what the sheet's header says about it. */
function sheetSongs(c: Checklist) {
  return c.sets.flatMap((set) => {
    const numbers = songNumbers(set)
    return set.items
      .filter((i): i is Song => i.kind === 'song' && !!i.sheet)
      .map((song) => ({ song, number: numbers.get(song.id), set: set.title.trim() }))
  })
}

/**
 * A song's chord sheet beside the form, one view at a time so each gets the
 * whole pane: its Markdown to edit, or the sheet as the band will get it. The
 * form and this edit the same song.
 */
export default function SheetPanel({ checklist, dispatch, songId, onSongChange, visible, active, onActive }: Props) {
  const [view, setView] = useSheetView()
  const entries = sheetSongs(checklist)
  const entry = entries.find((e) => e.song.id === songId) ?? entries[0]
  if (!entry) return null
  const { song } = entry
  const sheet = song.sheet!

  return (
    <div className="mdpreview mdsheet">
      <div className="mdpreview__head">
        {/* The pane's tab already says Chord sheet. */}
        <h2 className="visually-hidden">Chord sheet</h2>
        {entries.length > 1 && (
          <div className="mdsheet__pick">
            <Combobox
              label="Song"
              value={song.id}
              options={entries.map((e) => ({
                value: e.song.id,
                label: `${e.number ? `${e.number}. ` : ''}${e.song.name.trim() || 'Untitled song'}`,
                sub: e.set || undefined,
              }))}
              onChange={onSongChange}
            />
          </div>
        )}
        <Segmented label="Chord sheet view" value={view} onChange={setView} options={VIEWS} size="sm" />
        <p className="mdpreview__detail mdsheet__about">
          {view === 'markdown'
            ? `${song.name.trim() || 'Untitled song'}${song.key ? ` in ${song.key}` : ', no key yet'} · read from ${
                sheet.source || 'a PDF'
              }. Change the name or key on the song’s card.`
            : `As the band gets it${song.key ? `, in ${song.key}` : ''}, after the checklist. Notes print beside their lines.`}
        </p>
      </div>

      {sheet.review && (
        <div className="mdsheet__review" role="note">
          <IconAlertTriangle size={18} aria-hidden="true" />
          <p>
            Some of the PDF couldn’t be read ({sheet.review}). Check the lines against the printed
            sheet and fix them in Markdown.
          </p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              dispatch({ type: 'setSheet', songId: song.id, sheet: { ...sheet, review: undefined } })
            }
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Both stay mounted: back in Markdown, the caret and scroll are where they were. */}
      <div hidden={view !== 'markdown'}>
        <SheetEditor
          key={song.id}
          song={song}
          dispatch={dispatch}
          active={active?.songId === song.id ? active : null}
          onActive={onActive}
        />
      </div>
      <div hidden={view !== 'sheet'}>
        <SheetPreview
          song={song}
          meta={{ number: entry.number, set: entry.set, date: checklist.date }}
          visible={visible && view === 'sheet'}
        />
      </div>
    </div>
  )
}

/**
 * The sheet's Markdown. What's typed stays as typed: it's parsed into the
 * song a moment later, and replaced only when the song changes from
 * elsewhere (the card, Undo) in a way the text doesn't already say, so the
 * caret never jumps. Behind the text, a copy of it in the same type shows the
 * chords, headings and notes apart.
 */
function SheetEditor({
  song,
  dispatch,
  active,
  onActive,
}: {
  song: Song
  dispatch: Dispatch<Action>
  active: ActiveSection | null
  onActive: (songId: string, sectionId: string, from: 'md') => void
}) {
  const [text, setText] = useState(() => sheetToEditorText(song))
  const textRef = useRef<HTMLTextAreaElement>(null)
  const highlightRef = useRef<HTMLPreElement>(null)
  // The mark eases to its new place, so scrolling aims at where it ends up.
  const anchorRef = useRef<HTMLSpanElement>(null)
  // The section marked beside the text, as an index into its sections.
  const [markIndex, setMarkIndex] = useState(-1)
  const [mark, setMark] = useState<{ top: number; height: number } | null>(null)
  const [width, setWidth] = useState(0)
  const scrollToMark = useRef(false)
  const id = useId()
  const latest = useRef(song)
  latest.current = song
  const pending = useRef<{ timer: number; text: string } | null>(null)
  const lang = isTamil(text) ? 'ta' : undefined
  const runs = useMemo(() => text.split('\n').map(editorLineRuns), [text])

  function apply(value: string) {
    const current = latest.current
    if (!current.sheet) return
    dispatch({ type: 'setSheet', songId: current.id, sheet: editorTextToSheet(value, current.sheet) })
  }

  function flush() {
    const p = pending.current
    if (!p) return
    clearTimeout(p.timer)
    pending.current = null
    apply(p.text)
  }

  // Leaving the editor (or switching song) never drops the last keystrokes.
  useEffect(() => flush, [])

  // A section picked on the card: mark it here and bring it into view. Work
  // moved on to something that isn't a section: no mark.
  useEffect(() => {
    if (!active) {
      setMarkIndex(-1)
      return
    }
    if (active.from !== 'card' || !song.sheet) return
    const index = song.sheet.sections.findIndex((x) => x.id === active.sectionId)
    if (index < 0) return
    setMarkIndex(index)
    scrollToMark.current = true
    // Only a new pick from the card should move the text.
  }, [active?.nonce])

  // Hidden, shown, narrower: the lines wrap differently, so measure again.
  useEffect(() => {
    const ta = textRef.current
    if (!ta || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(ta.offsetWidth))
    ro.observe(ta)
    return () => ro.disconnect()
  }, [])

  // The colours behind the text wrap exactly as the text does: the same box and type.
  useLayoutEffect(() => {
    const ta = textRef.current
    const hl = highlightRef.current
    if (!ta || !hl || !ta.offsetWidth) return
    const cs = getComputedStyle(ta)
    for (const p of HIGHLIGHT_MIRRORED) hl.style[p] = cs[p]
    // Notes slant only where slanting keeps every width (a face with no
    // italic of its own); a real italic would pull the letters off the caret.
    const slant = () => {
      if (slantKeepsWidths(cs)) hl.dataset.slant = ''
      else delete hl.dataset.slant
    }
    slant()
    let live = true
    document.fonts?.ready.then(() => live && slant())
    return () => {
      live = false
    }
  }, [width, lang])

  useLayoutEffect(() => {
    const ta = textRef.current
    const range = markIndex >= 0 ? sectionRanges(text)[markIndex] : undefined
    setMark(ta && range && width ? measureRange(ta, range.start, range.end) : null)
  }, [markIndex, text, width])

  useEffect(() => {
    if (!mark || !scrollToMark.current) return
    scrollToMark.current = false
    anchorRef.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [mark])

  /** The caret moved: mark its section, and tell the card when it's a different one. */
  function caretMoved(ta: HTMLTextAreaElement) {
    const index = sectionIndexAt(ta.value, ta.selectionStart)
    if (index === markIndex) return
    setMarkIndex(index)
    const current = latest.current
    if (index < 0 || !current.sheet) return
    const section = editorTextToSheet(ta.value, current.sheet).sections[index]
    if (section) onActive(current.id, section.id, 'md')
  }

  // The song changed from elsewhere: follow it, unless the text already says so.
  useEffect(() => {
    if (pending.current || !song.sheet) return
    if (!sameSheet(editorTextToSheet(text, song.sheet), song.sheet)) setText(sheetToEditorText(song))
    // Only a change to the song should move the text, not typing.
  }, [song])

  return (
    <div className="field mdsheet__editor">
      {/* The view switch already says Markdown. */}
      <label className="visually-hidden" htmlFor={id}>
        Chord sheet as Markdown
      </label>
      {/* Paper: the Markdown is written on the page's own ground, inside the cloth. */}
      <div className="mdsheet__field md-paper">
        {/* The section being worked on, here or on the card: a band behind its lines. */}
        {mark && (
          <>
            <span className="mdsheet__mark" aria-hidden="true" style={{ top: mark.top, height: mark.height }} />
            <span ref={anchorRef} className="mdsheet__anchor" aria-hidden="true" style={{ top: mark.top, height: mark.height }} />
          </>
        )}
        <pre ref={highlightRef} className="mdsheet__highlight" aria-hidden="true" lang={lang}>
          {runs.map((line, i) => (
            <Fragment key={i}>
              {i > 0 && '\n'}
              {line.map((run, j) =>
                run.kind ? (
                  <span key={j} className={`mdsheet__tok-${run.kind}`}>
                    {run.text}
                  </span>
                ) : (
                  run.text
                ),
              )}
            </Fragment>
          ))}
        </pre>
        <AutoTextarea
          ref={textRef}
          id={id}
          className="mdsheet__text"
          spellCheck={false}
          lang={lang}
          aria-describedby={`${id}-help`}
          value={text}
          onChange={(e) => {
            const value = e.target.value
            setText(value)
            if (pending.current) clearTimeout(pending.current.timer)
            pending.current = {
              text: value,
              timer: window.setTimeout(() => {
                pending.current = null
                apply(value)
              }, 200),
            }
          }}
          onScroll={(e) => {
            const hl = highlightRef.current
            if (!hl) return
            hl.scrollTop = e.currentTarget.scrollTop
            hl.scrollLeft = e.currentTarget.scrollLeft
          }}
          onBlur={flush}
          onSelect={(e) => caretMoved(e.currentTarget)}
          onFocus={(e) => caretMoved(e.currentTarget)}
        />
      </div>
      <p className="mdsheet__help" id={`${id}-help`}>
        <code>## Chorus</code> starts a section. <code>[D]</code> before a syllable puts a chord on it.{' '}
        <code>&gt; note</code> under a heading or a line puts a note beside it.
      </p>
    </div>
  )
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const MIRRORED = [
  'boxSizing',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'wordSpacing',
  'lineHeight',
  'textTransform',
  'textIndent',
  'tabSize',
  'whiteSpace',
  'overflowWrap',
  'wordBreak',
] as const

/** Whether the text's face, slanted, keeps its widths: true when the browser slants the upright face. */
function slantKeepsWidths(cs: CSSStyleDeclaration): boolean {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return false
  const sample = 'Pads only, soft — மெதுவாக 1234'
  const font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  ctx.font = font
  const upright = ctx.measureText(sample).width
  ctx.font = `italic ${font}`
  return Math.abs(ctx.measureText(sample).width - upright) < 0.5
}

/** The text's box and type, for the highlighting behind it, so every glyph sits under its own. */
const HIGHLIGHT_MIRRORED = [
  ...MIRRORED,
  'fontStretch',
  'fontKerning',
  'fontFeatureSettings',
  'fontVariationSettings',
  'fontVariantLigatures',
  'textRendering',
  'direction',
] as const

/**
 * Where a stretch of a textarea's text sits, from the textarea's top: its
 * text laid out again in a hidden copy with the same width and type, so lines
 * that wrap are counted as they show.
 */
function measureRange(ta: HTMLTextAreaElement, start: number, end: number) {
  if (!ta.offsetWidth) return null
  const cs = getComputedStyle(ta)
  const mirror = document.createElement('div')
  for (const p of MIRRORED) mirror.style[p] = cs[p]
  Object.assign(mirror.style, {
    position: 'absolute',
    visibility: 'hidden',
    top: '0',
    left: '-9999px',
    width: `${ta.offsetWidth}px`,
    height: 'auto',
  })
  const value = ta.value
  const span = document.createElement('span')
  span.textContent = value.slice(start, end) || '\u200b'
  mirror.append(value.slice(0, start), span, `${value.slice(end)}\u200b`)
  document.body.append(mirror)
  const box = mirror.getBoundingClientRect()
  const rects = span.getClientRects()
  const line = parseFloat(cs.lineHeight) || 0
  let out: { top: number; height: number } | null = null
  if (rects.length) {
    const first = rects[0]
    const last = rects[rects.length - 1]
    // A line box is taller than its text: take in the leading above and below.
    const top = first.top - box.top - Math.max(0, line - first.height) / 2
    const bottom = last.bottom - box.top + Math.max(0, line - last.height) / 2
    out = { top, height: bottom - top }
  }
  mirror.remove()
  return out
}

/** The sheet as it will print, drawn by the export's own renderer. */
function SheetPreview({
  song,
  meta,
  visible,
}: {
  song: Song
  meta: { number?: number; set?: string; date?: string }
  visible: boolean
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState(0)
  const { number, set, date } = meta

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    const t = setTimeout(async () => {
      const stage = stageRef.current
      if (!stage) return
      const layout = await layoutChordSheet(song, 'a4', { number, set, date })
      if (cancelled) return
      const width = stage.clientWidth
      const scale = (width / layout.pageSize(0).width) * Math.min(window.devicePixelRatio || 1, 2)
      const canvases = Array.from({ length: layout.pageCount }, (_, i) => {
        const c = layout.paint(i, scale)
        c.className = 'mdpreview__page'
        c.setAttribute('role', 'img')
        c.setAttribute(
          'aria-label',
          layout.pageCount > 1 ? `Chord sheet, page ${i + 1} of ${layout.pageCount}` : 'Chord sheet preview',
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
  }, [song, visible, number, set, date])

  return (
    <div className="mdpreview__stage" data-format="a4">
      {pages === 0 && <Skeleton height="24rem" />}
      <div ref={stageRef} className="mdpreview__pages" />
      {pages > 1 && <p className="mdpreview__count">{pages} pages</p>}
    </div>
  )
}
