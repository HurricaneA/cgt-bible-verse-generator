/*
 * A runsheet as a Markdown file: what Save writes and Open reads back. People
 * read it too (in a notes app, on GitHub, in WhatsApp), so it's plain
 * Markdown that renders sensibly anywhere:
 *
 *   ---
 *   runsheet: 1
 *   date: 2026-12-06
 *   service: "6:00am"
 *   occasion: "Second Sunday of Advent"
 *   church: "Grace Church"
 *   columns: ["People", "Audio", "MM", "Lights"]
 *   ---
 *
 *   # Runsheet · Sunday, 6 December 2026 · 6:00am       (display only)
 *
 *   ## Worship                                           a section
 *
 *   ### Amazing Grace                                    an item
 *   6:00am · 5 min · Song · Key: D · **Service starts**  its details
 *
 *   - **People:** Jo Bloggs                              its cells
 *   - **MM:** Lyrics
 *
 *   Notes, as plain paragraphs.                          its notes
 *
 * The data:
 * - The front matter: the service time, and the team columns by name, in
 *   order, as a JSON list (which is YAML too).
 * - The details line straight under each item's heading, its parts joined by
 *   " · ": the start time, then the length ("5 min", "1 h 30 min", "0 min"
 *   for a row that only marks a time), then "Song", "Key: D" and, on the one
 *   row that starts the service, **Service starts**, each only when they apply.
 *
 * The start times and the title line are for people. They're worked out again
 * on every read, so they can never disagree with the lengths.
 *
 * Rows are a flat list: a section is just a ## heading, so two sections may
 * share a title, a section may have no items, and items may come before the
 * first section.
 *
 * Cells are bullets named after their column, in column order, with an empty
 * cell left out. When two columns share a name, an empty one keeps its place
 * (`- **People:**`) if a later one of that name has something in it, so the
 * names still pair up in order. A cell's further lines are indented 2 spaces.
 *
 * Notes come last, after a blank line. Every line is escaped so it stays text
 * ("\- ", "\#", "1\.", "\*bold\*"), and its leading spaces and tabs are
 * written &#32; and &#9;, so they can't be read as a cell's indented line.
 *
 * Whatever this page writes reads back exactly: text is escaped the CommonMark
 * way, with backslashes, only where it would otherwise change meaning. Reading
 * is forgiving:
 * - The line under a heading is its details only if every part of it reads as
 *   one; otherwise it's the first line of the notes.
 * - A bullet that names a column (in any case) is a cell. With no columns in
 *   the front matter, a **Label:** bullet makes one, up to six. Any other
 *   bullet is kept as notes.
 * - With no front matter, a file opens only if some item has a length, so a
 *   checklist typed by hand isn't taken for a runsheet. An MD checklist
 *   (`md-checklist:` in its front matter) never is.
 */

import { longDate } from './checklist'
import {
  BOLD_LABEL,
  canonicalText,
  escHeading,
  escInline,
  escLine,
  frontValue,
  headingText,
  oneLine,
  readFrontMatter,
  textLines,
  unescape,
} from './markdown-text'
import { DEFAULT_SERVICE, MAX_COLUMNS, normalizeRunsheet, type RunColumn, type RunItem, type Runsheet } from './runsheet'
import { computeTimes, formatMinutes, formatTime, parseMinutes, parseTime } from './runsheet-time'

const KEY = 'runsheet'
/** The newest this page reads, and what it writes. */
const VERSION = 1
const CHECKLIST_KEY = 'md-checklist'
const ANCHOR_MARK = '**Service starts**'

/** Notes as the file keeps them: canonical, with no blank lines before the first. */
const canonicalNotes = (s: string) => canonicalText(s).replace(/^\n+/, '')

/* ---- writing ------------------------------------------------------------- */

/** Leading spaces and tabs as character references, so they don't read as indentation. */
const keepIndent = (s: string) =>
  s.replace(/^[ \t]+/, (ws) => ws.replace(/ /g, '&#32;').replace(/\t/g, '&#9;'))

function noteLines(notes: string): string[] {
  const text = canonicalNotes(notes)
  if (!text) return []
  // A leading & is escaped too, so "&#32;" typed as text stays text.
  return text.split('\n').map((l) => (l ? keepIndent(escLine(l).replace(/^([ \t]*)&/, '$1\\&')) : ''))
}

function cellLines(columns: RunColumn[], item: RunItem): string[] {
  const names = columns.map((c) => oneLine(c.name))
  const values = columns.map((c) => canonicalText(item.cells[c.id] ?? ''))
  const out: string[] = []
  names.forEach((name, i) => {
    const holdsPlace = names.some((n, j) => j > i && n === name && values[j])
    if (!values[i] && !holdsPlace) return
    // A name ending in ":" would be read as the separator.
    const label = escInline(name).replace(/:$/, '\\:')
    const [first, rest] = textLines(values[i], '  ', '')
    out.push(`- **${label}:**${first}`, ...rest)
  })
  return out
}

function detailLine(item: RunItem, start: number, anchor: boolean): string {
  const parts = [formatTime(start), formatMinutes(item.minutes)]
  if (item.song) parts.push('Song')
  const key = oneLine(item.key)
  if (key) parts.push(`Key: ${escInline(key)}`)
  if (anchor) parts.push(ANCHOR_MARK)
  return parts.join(' · ')
}

export function runsheetToMarkdown(rs: Runsheet): string {
  const times = computeTimes(rs)
  const out = [
    '---',
    `${KEY}: ${VERSION}`,
    `date: ${rs.date}`,
    // JSON strings are valid YAML, so a colon or quote can't break the header.
    `service: ${JSON.stringify(formatTime(rs.service))}`,
    `occasion: ${JSON.stringify(oneLine(rs.title))}`,
    `church: ${JSON.stringify(oneLine(rs.church))}`,
    `columns: [${rs.columns.map((c) => JSON.stringify(oneLine(c.name))).join(', ')}]`,
    '---',
    '',
    `# ${escHeading(`Runsheet · ${longDate(rs.date) || 'undated'} · ${formatTime(rs.service)}`)}`,
  ]

  for (const row of rs.rows) {
    out.push('')
    if (row.kind === 'section') {
      out.push(`## ${escHeading(row.title)}`.trimEnd())
      continue
    }
    const start = times.rows.get(row.id)?.start ?? rs.service
    out.push(`### ${escHeading(row.title)}`.trimEnd(), detailLine(row, start, row.id === rs.anchorId))
    const cells = cellLines(rs.columns, row)
    if (cells.length) out.push('', ...cells)
    const notes = noteLines(row.notes)
    if (notes.length) out.push('', ...notes)
  }
  return out.join('\n') + '\n'
}

/* ---- reading ------------------------------------------------------------- */

interface Details {
  minutes: number
  song: boolean
  key: string
  anchor: boolean
  /** The start time written on the line, if any: only used when the front matter has no service. */
  written: number | null
  /** It has a length or the service mark: proof enough that this is a runsheet. */
  timed: boolean
}

const ANCHOR_AT_END = /(?:^|\s*·\s*)(\*\*)?\s*service starts\s*\1\s*$/i
const KEY_PART = /(?:^|\s*·\s*)key\s*:\s*/i

/** An item's details line, or null if any part of it isn't a detail. */
function readDetails(line: string): Details | null {
  let s = line.trim()
  const anchor = ANCHOR_AT_END.exec(s)
  if (anchor) s = s.slice(0, anchor.index)
  // The key runs to the end, so one with a "·" in it still reads back.
  let key = ''
  const k = KEY_PART.exec(s)
  if (k) {
    key = unescape(s.slice(k.index + k[0].length).trim())
    s = s.slice(0, k.index)
  }
  let song = false
  const rest: string[] = []
  for (const part of s.split('·').map((p) => p.trim()).filter(Boolean)) {
    if (/^song$/i.test(part)) song = true
    else rest.push(part)
  }
  if (!anchor && !k && !song && !rest.length) return null

  // The length is the last part that reads as one; every other part is a time.
  let at = -1
  for (let j = rest.length - 1; j >= 0 && at < 0; j--) if (parseMinutes(rest[j]) !== null) at = j
  let written: number | null = null
  for (let j = 0; j < rest.length; j++) {
    if (j === at) continue
    const t = parseTime(rest[j])
    if (t === null) return null
    written ??= t
  }
  const minutes = at < 0 ? 0 : (parseMinutes(rest[at]) ?? 0)
  return { minutes, song, key, anchor: !!anchor, written, timed: at >= 0 || !!anchor }
}

/** The front matter's column list: JSON, or YAML's unquoted [People, Audio]. */
function readColumns(raw: string | undefined): string[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string')
  } catch {
    /* not JSON: read it as YAML's plain list */
  }
  const inner = raw.replace(/^\s*\[/, '').replace(/\]\s*$/, '').trim()
  return inner ? inner.split(',').map((s) => frontValue(s.trim())) : []
}

/** A notes line back to its text: leading &#32; and &#9; first, then the escapes. */
const noteText = (l: string) =>
  l.trim()
    ? unescape(l.replace(/^(?:&#32;|&#9;)+/, (run) => run.replace(/&#32;/g, ' ').replace(/&#9;/g, '\t')))
    : ''

interface LooseItem {
  kind: 'item'
  id: string
  title: string
  minutes: number
  song: boolean
  key: string
  notes: string
  cells: Record<string, string>
  written: number | null
}
type LooseRow = { kind: 'section'; id: string; title: string } | LooseItem

/**
 * Reads a runsheet written by runsheetToMarkdown, or typed by hand. 'newer'
 * when a later version of the page wrote it; null when it isn't a runsheet
 * (an MD checklist included).
 */
export function markdownToRunsheet(md: string): Runsheet | 'newer' | null {
  const lines = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  const { meta, raw, next } = readFrontMatter(lines)
  if (meta.has(CHECKLIST_KEY)) return null
  const version = meta.has(KEY) ? Number(meta.get(KEY)) : null
  if (version !== null && version > VERSION) return 'newer'

  const declared = readColumns(raw.get('columns'))
  const columns: RunColumn[] = declared.map((name, i) => ({ id: `c${i}`, name }))
  const rows: LooseRow[] = []
  let anchorId: string | null = null
  let timed = false

  // The item being read: its cells so far (and the one still open), then its notes.
  let item: LooseItem | null = null
  let used = new Set<string>()
  let cell: { col: string; lines: string[] } | null = null
  let blanks = 0
  let inNotes = false
  let notes: string[] = []

  const closeCell = () => {
    if (cell && item) {
      const value = canonicalText(cell.lines.join('\n'))
      if (value) item.cells[cell.col] = value
    }
    cell = null
    blanks = 0
  }
  const closeItem = () => {
    closeCell()
    if (item) item.notes = canonicalNotes(notes.map(noteText).join('\n'))
    item = null
    used = new Set()
    inNotes = false
    notes = []
  }

  /** The next unused column of this name; or, with none declared, a new one. */
  const columnFor = (label: string, canAdd: boolean): string | null => {
    const free = columns.filter((c) => !used.has(c.id))
    const col =
      free.find((c) => c.name === label) ?? free.find((c) => c.name.toLowerCase() === label.toLowerCase())
    if (col) return col.id
    if (!canAdd || declared.length || columns.length >= MAX_COLUMNS) return null
    const added = { id: `c${columns.length}`, name: label }
    columns.push(added)
    return added.id
  }

  /** "**People:** Jo Bloggs", or "People: Jo Bloggs" for a column there is. */
  const readCell = (s: string): { col: string; first: string } | null => {
    const b = BOLD_LABEL.exec(s)
    if (b) {
      const col = columnFor(unescape(b[1]), !!(b[2] || b[3]))
      return col ? { col, first: unescape(b[4] ?? '') } : null
    }
    const p = /^([^:*\\]+?):(?:[ \t](.*))?$/.exec(s)
    const col = p ? columnFor(p[1].trim(), false) : null
    return p && col ? { col, first: unescape(p[2] ?? '') } : null
  }

  for (let i = next; i < lines.length; i++) {
    const line = lines[i]
    let m: RegExpExecArray | null
    if ((m = /^(#{1,6})(?:[ \t]+(.*))?$/.exec(line))) {
      closeItem()
      const level = m[1].length
      const title = headingText(m[2] ?? '')
      if (level === 2) rows.push({ kind: 'section', id: `r${rows.length}`, title })
      else if (level > 2) {
        const it: LooseItem = {
          kind: 'item',
          id: `r${rows.length}`,
          title,
          minutes: 0,
          song: false,
          key: '',
          notes: '',
          cells: {},
          written: null,
        }
        rows.push(it)
        item = it
        const d = lines[i + 1]?.trim() ? readDetails(lines[i + 1]) : null
        if (d) {
          i++
          it.minutes = d.minutes
          it.song = d.song
          it.key = d.key
          it.written = d.written
          if (d.anchor && anchorId === null) anchorId = it.id
          timed ||= d.timed
        }
      }
      // The # title line is for people; the front matter holds the data.
      continue
    }
    // Words outside an item (under the title, or a section heading) aren't kept.
    if (!item) continue
    const blank = !line.trim()

    if (!inNotes) {
      if (cell) {
        if (blank) {
          blanks++
          continue
        }
        if (line.startsWith('  ')) {
          cell.lines.push(...Array<string>(blanks).fill(''), unescape(line.slice(2)))
          blanks = 0
          continue
        }
        closeCell()
      }
      if (blank) continue
      const b = /^[-*+][ \t]+(.*)$/.exec(line)
      const c = b ? readCell(b[1]) : null
      if (c) {
        used.add(c.col)
        cell = { col: c.col, lines: [c.first] }
        continue
      }
      inNotes = true
    }
    notes.push(line)
  }
  closeItem()

  if (version === null && !timed) return null

  // A file with no service time: the time written on the row that starts it.
  const items = rows.filter((r): r is LooseItem => r.kind === 'item')
  const written = (items.find((r) => r.id === anchorId) ?? items[0])?.written ?? null
  return normalizeRunsheet({
    date: meta.get('date') ?? '',
    service: parseTime(meta.get('service') ?? '') ?? written ?? DEFAULT_SERVICE,
    anchorId,
    title: meta.get('occasion') ?? meta.get('title') ?? '',
    church: meta.get('church') ?? '',
    columns,
    rows,
  })
}
