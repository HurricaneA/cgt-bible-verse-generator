/*
 * The MD checklist as a Markdown file: what Save writes and Open reads back.
 * People read it too (in a notes app, on GitHub, in WhatsApp), so it's plain
 * Markdown that renders sensibly anywhere:
 *
 *   ---
 *   md-checklist: 1
 *   date: 2026-12-20
 *   occasion: "Christmas Sunday"
 *   church: "Grace Church"
 *   ---
 *
 *   # MD checklist · Sunday, 20 December 2026      (display only)
 *
 *   ## Worship                                      a set
 *
 *   ### Paralogam Thirakka                          a song
 *   Key: F
 *
 *   - **Intro:** Pads only till the chorus          its parts
 *   - **Ending (Crash):** in F
 *   - **Remember:** the pause in the chorus
 *
 *   > **Announcement:** Pastor John                 a cue
 *
 * A song with a chord sheet carries it after its parts, as a fenced block
 * (```chordsheet … ```, see chordsheet.ts). Files with one are version 2, so
 * an older page says "saved by a newer version" instead of misreading it.
 *
 * Whatever this page writes reads back exactly: text is escaped the CommonMark
 * way, with backslashes, but only where it would otherwise change meaning, so
 * chords like F#m stay readable. Reading is forgiving, so a list typed by hand
 * opens too: an unknown bullet in a song becomes a note.
 */

import {
  ENDINGS,
  PARTS,
  PART_ORDER,
  longDate,
  normalizeChecklist,
  type Checklist,
  type Cue,
  type EndingStyle,
  type Part,
  type PartType,
} from './checklist'
import { SHEET_FENCE_INFO, sheetBlock, sheetFromBlock, type ChordSheet } from './chordsheet'

const KEY = 'md-checklist'
/** The newest this page reads. It writes 1 unless a song has a chord sheet. */
const VERSION = 2

/* ---- escaping ------------------------------------------------------------ */

/** Inline formatting characters. `#`, `>` and list markers only matter at a line start. */
const escInline = (s: string) => s.replace(/[\\`*_[]/g, '\\$&').replace(/<(?=[A-Za-z/!?])/g, '\\<')

/** A line of free text: inline escapes, plus anything that would start a block. */
const escLine = (s: string) =>
  escInline(s)
    .replace(/^(\s*)([#>+=~-])/, '$1\\$2')
    .replace(/^(\s*\d+)([.)])/, '$1\\$2')

/** Names and titles: one line, and a trailing # run isn't a closing sequence. */
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim()
const escHeading = (s: string) => escInline(oneLine(s)).replace(/(^|\s)(#+)$/, '$1\\$2')

const unescape = (s: string) => s.replace(/\\([!-/:-@[-`{-~])/g, '$1')

/**
 * The form text takes in the file: line endings unified, whitespace-only lines
 * emptied, trailing whitespace dropped. None of it shows on the sheet.
 */
export const canonicalText = (s: string) =>
  s.replace(/\r\n?/g, '\n').replace(/^[ \t]+$/gm, '').trimEnd()

/* ---- writing ------------------------------------------------------------- */

function partLabel(p: Part): string {
  if (p.type === 'note' && p.remember) return 'Remember'
  const label = PARTS[p.type].longLabel ?? PARTS[p.type].label
  if (p.type !== 'ending') return label
  const style = ENDINGS.find((e) => e.value === p.ending)?.label
  return style ? `${label} (${style})` : label
}

/** First line after the label; the rest indented under it (a part) or quoted (a cue). */
function textLines(text: string, prefix: string, blank: string): [string, string[]] {
  const [first, ...rest] = canonicalText(text).split('\n')
  return [first ? ` ${escLine(first)}` : '', rest.map((l) => (l ? prefix + escLine(l) : blank))]
}

function cueLines(c: Cue): string[] {
  // A label ending in ":" would be read as the separator.
  const label = escInline(oneLine(c.label)).replace(/:$/, '\\:')
  const [first, rest] = textLines(c.text, '> ', '>')
  const head = canonicalText(c.text) || !label ? `> **${label}:**${first}` : `> **${label}**`
  return [head, ...rest]
}

export function checklistToMarkdown(c: Checklist): string {
  const title = c.title.trim()
  const sheets = c.sets.some((s) => s.items.some((i) => i.kind === 'song' && i.sheet))
  const out = [
    '---',
    `${KEY}: ${sheets ? 2 : 1}`,
    `date: ${c.date}`,
    // JSON strings are valid YAML, so a colon or quote can't break the header.
    `occasion: ${JSON.stringify(oneLine(c.title))}`,
    `church: ${JSON.stringify(oneLine(c.church))}`,
    '---',
    '',
    `# ${escHeading(`MD checklist · ${longDate(c.date) || 'undated'}${title ? ` · ${title}` : ''}`)}`,
  ]

  for (const set of c.sets) {
    out.push('', `## ${escHeading(set.title)}`.trimEnd())
    for (const item of set.items) {
      out.push('')
      if (item.kind === 'cue') {
        out.push(...cueLines(item))
        continue
      }
      out.push(`### ${escHeading(item.name)}`.trimEnd())
      if (item.key.trim()) out.push(`Key: ${escInline(oneLine(item.key))}`)
      if (item.parts.length) out.push('')
      for (const p of item.parts) {
        const [first, rest] = textLines(p.text, '  ', '')
        out.push(`- **${partLabel(p)}:**${first}`, ...rest)
      }
      if (item.sheet) out.push('', ...sheetBlock(item.sheet))
    }
  }
  return out.join('\n') + '\n'
}

/* ---- reading ------------------------------------------------------------- */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')

const PART_BY_LABEL = new Map<string, PartType>()
for (const t of PART_ORDER) {
  PART_BY_LABEL.set(norm(PARTS[t].label), t)
  if (PARTS[t].longLabel) PART_BY_LABEL.set(norm(PARTS[t].longLabel!), t)
}

interface LoosePart {
  type: PartType
  text: string
  ending?: EndingStyle
  remember?: boolean
}

/** "Intro", "Ending (Crash)", "Remember"… → a part, or null if it isn't one. */
function partFromLabel(label: string): Omit<LoosePart, 'text'> | null {
  if (norm(label) === 'remember') return { type: 'note', remember: true }
  const ending = /^\s*ending\s*\((.*)\)\s*$/i.exec(label)
  if (ending) {
    const style = ENDINGS.find((e) => norm(e.label) === norm(ending[1]))
    return { type: 'ending', ending: style?.value ?? 'other' }
  }
  const type = PART_BY_LABEL.get(norm(label))
  return type ? { type } : null
}

// **Label:** text, **Label**: text, **Label** text. The label skips escaped pairs.
const BOLD_LABEL = /^\*\*((?:\\.|[^\\])*?)(:?)\*\*(:?)(?:[ \t](.*))?$/
const CUE_HEAD = /^> ?(\*\*.*)$/

function bullet(s: string): LoosePart {
  const bold = BOLD_LABEL.exec(s)
  const plain = bold ? null : /^([A-Za-z][A-Za-z ()-]*?):(?:[ \t](.*))?$/.exec(s)
  const label = bold ? unescape(bold[1]) : plain?.[1]
  const rest = (bold ? bold[4] : plain?.[2]) ?? ''
  const part = label !== undefined ? partFromLabel(label) : null
  if (part) return { ...part, text: unescape(rest) }
  // Not a part this page knows: keep every word as a note.
  return { type: 'note', text: label !== undefined ? `${label}: ${unescape(rest)}` : unescape(s) }
}

function heading(content: string): string {
  return unescape(content.replace(/(^|[ \t]+)#+[ \t]*$/, '').trim())
}

function frontValue(raw: string): string {
  if (raw.startsWith('"')) {
    try {
      const v = JSON.parse(raw)
      if (typeof v === 'string') return v
    } catch {
      /* not JSON after all: use it as written */
    }
  }
  return raw.replace(/^'(.*)'$/, '$1')
}

type LooseItem =
  | { kind: 'song'; name: string; key: string; parts: LoosePart[]; sheet?: ChordSheet }
  | { kind: 'cue'; label: string; text: string }

/** Reads a checklist written by checklistToMarkdown, or typed by hand. */
export function markdownToChecklist(md: string): Checklist | 'newer' | null {
  const lines = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  let i = 0

  const meta = new Map<string, string>()
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, n) => n > 0 && l.trim() === '---')
    if (end > 0) {
      for (const line of lines.slice(1, end)) {
        const m = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(line)
        if (m) meta.set(m[1].toLowerCase(), frontValue(m[2]))
      }
      i = end + 1
    }
  }
  const version = meta.has(KEY) ? Number(meta.get(KEY)) : null
  if (version !== null && version > VERSION) return 'newer'

  const sets: { title: string; items: LooseItem[] }[] = []
  let song: Extract<LooseItem, { kind: 'song' }> | null = null
  let songs = 0
  // The multi-line text currently being read, and what it belongs to.
  let open: { kind: 'part' | 'cue'; target: { text: string }; lines: string[] } | null = null
  let blanks = 0

  const close = () => {
    if (open) open.target.text = canonicalText(open.lines.join('\n'))
    open = null
    blanks = 0
  }
  const add = (item: LooseItem) => {
    if (!sets.length) sets.push({ title: '', items: [] })
    sets[sets.length - 1].items.push(item)
  }
  /** A cue from the text after "> " (or a bold-led paragraph), still escaped. */
  const cue = (raw: string) => {
    const b = BOLD_LABEL.exec(raw)
    const c: LooseItem = { kind: 'cue', label: b ? unescape(b[1]) : '', text: '' }
    add(c)
    open = { kind: 'cue', target: c, lines: [unescape(b ? (b[4] ?? '') : raw)] }
    song = null
  }

  for (; i < lines.length; i++) {
    const line = lines[i]
    const blank = !line.trim()

    if (open?.kind === 'part') {
      if (blank) {
        blanks++
        continue
      }
      if (line.startsWith('  ')) {
        open.lines.push(...Array<string>(blanks).fill(''), unescape(line.slice(2)))
        blanks = 0
        continue
      }
      close()
    } else if (open?.kind === 'cue') {
      if (line.startsWith('>') && !CUE_HEAD.test(line)) {
        open.lines.push(unescape(line.replace(/^> ?/, '')))
        continue
      }
      close()
    }
    if (blank) continue

    let m: RegExpExecArray | null
    // A song's chord sheet: everything up to the closing fence, read as it is.
    if (song && (m = new RegExp(`^(\`{3,})${SHEET_FENCE_INFO}[ \t]*$`).exec(line))) {
      const fence = m[1]
      const content: string[] = []
      for (i++; i < lines.length; i++) {
        if (new RegExp(`^${fence}\`*[ \t]*$`).test(lines[i])) break
        content.push(lines[i])
      }
      song.sheet = sheetFromBlock(content.join('\n'))
      continue
    }
    if ((m = /^(#{1,6})(?:[ \t]+(.*))?$/.exec(line))) {
      const level = m[1].length
      if (level === 1) song = null // the title line is for people; the header holds the data
      else if (level === 2) {
        sets.push({ title: heading(m[2] ?? ''), items: [] })
        song = null
      } else {
        song = { kind: 'song', name: heading(m[2] ?? ''), key: '', parts: [] }
        add(song)
        songs++
      }
      continue
    }
    // Content before the first heading isn't part of any set.
    if (!sets.length) continue

    if (line.startsWith('>')) {
      cue(line.replace(/^> ?/, ''))
      continue
    }
    if (song && !song.parts.length && (m = /^key\s*:\s*(.*)$/i.exec(line))) {
      song.key = unescape(m[1].trim())
      continue
    }
    if ((m = /^[-*+][ \t]+(.*)$/.exec(line))) {
      const part = bullet(m[1])
      if (song) {
        song.parts.push(part)
        open = { kind: 'part', target: part, lines: [part.text] }
      } else cue(m[1])
      continue
    }
    // A bold-led paragraph is a cue; any other paragraph is a note in its song.
    const b = BOLD_LABEL.exec(line)
    if (b && !partFromLabel(unescape(b[1]))) cue(line)
    else if (song) {
      const part = bullet(line)
      song.parts.push(part)
      open = { kind: 'part', target: part, lines: [part.text] }
    } else cue(line)
  }
  close()

  if (version === null && songs === 0) return null
  return normalizeChecklist({
    date: meta.get('date') ?? '',
    title: meta.get('occasion') ?? meta.get('title') ?? '',
    church: meta.get('church') ?? '',
    sets,
  })
}
