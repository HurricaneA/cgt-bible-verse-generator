/*
 * Text helpers shared by Lampstand's Markdown save formats (the MD checklist
 * and the runsheet). Copied verbatim from checklist-markdown.ts so both
 * formats escape, unescape and tidy text the same way: CommonMark backslash
 * escapes, but only where a character would otherwise change meaning.
 *
 * The first six are the checklist's own. The rest (frontValue, headingText,
 * textLines, BOLD_LABEL, readFrontMatter) are the same file's private reading
 * helpers, shared here too so a second format doesn't copy them again.
 */

/* ---- escaping ------------------------------------------------------------ */

/** Inline formatting characters. `#`, `>` and list markers only matter at a line start. */
export const escInline = (s: string) => s.replace(/[\\`*_[]/g, '\\$&').replace(/<(?=[A-Za-z/!?])/g, '\\<')

/** A line of free text: inline escapes, plus anything that would start a block. */
export const escLine = (s: string) =>
  escInline(s)
    .replace(/^(\s*)([#>+=~-])/, '$1\\$2')
    .replace(/^(\s*\d+)([.)])/, '$1\\$2')

/** Names and titles: one line, and a trailing # run isn't a closing sequence. */
export const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim()
export const escHeading = (s: string) => escInline(oneLine(s)).replace(/(^|\s)(#+)$/, '$1\\$2')

export const unescape = (s: string) => s.replace(/\\([!-/:-@[-`{-~])/g, '$1')

/**
 * The form text takes in the file: line endings unified, whitespace-only lines
 * emptied, trailing whitespace dropped. None of it shows on the sheet.
 */
export const canonicalText = (s: string) =>
  s.replace(/\r\n?/g, '\n').replace(/^[ \t]+$/gm, '').trimEnd()

/* ---- writing ------------------------------------------------------------- */

/**
 * Multi-line text after a label: the first line (with its leading space, or ''
 * when empty), then the rest, each prefixed, with `blank` for empty lines.
 */
export function textLines(text: string, prefix: string, blank: string): [string, string[]] {
  const [first, ...rest] = canonicalText(text).split('\n')
  return [first ? ` ${escLine(first)}` : '', rest.map((l) => (l ? prefix + escLine(l) : blank))]
}

/* ---- reading ------------------------------------------------------------- */

/** **Label:** text, **Label**: text, **Label** text. The label skips escaped pairs. */
export const BOLD_LABEL = /^\*\*((?:\\.|[^\\])*?)(:?)\*\*(:?)(?:[ \t](.*))?$/

/** A heading's text: a closing # run dropped, escapes undone. */
export function headingText(content: string): string {
  return unescape(content.replace(/(^|[ \t]+)#+[ \t]*$/, '').trim())
}

/** A front-matter value: a JSON string when quoted, else as written. */
export function frontValue(raw: string): string {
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

/**
 * The `---` front matter at the top of a file, keys lower-cased. `raw` keeps
 * each value as written, for values that aren't strings (a list, say). `next`
 * is the first line after it, 0 when there's none.
 */
export function readFrontMatter(lines: string[]): {
  meta: Map<string, string>
  raw: Map<string, string>
  next: number
} {
  const meta = new Map<string, string>()
  const raw = new Map<string, string>()
  if (lines[0]?.trim() !== '---') return { meta, raw, next: 0 }
  const end = lines.findIndex((l, n) => n > 0 && l.trim() === '---')
  if (end < 0) return { meta, raw, next: 0 }
  for (const line of lines.slice(1, end)) {
    const m = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(line)
    if (m) {
      meta.set(m[1].toLowerCase(), frontValue(m[2]))
      raw.set(m[1].toLowerCase(), m[2])
    }
  }
  return { meta, raw, next: end + 1 }
}
