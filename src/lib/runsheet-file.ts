/*
 * The runsheet as a document file: its codec for the shared machinery in
 * doc-file.ts (Save's Markdown, the editable copy inside every PDF and PNG
 * export, Open), the same way checklist-file.ts serves the MD checklist.
 *
 * - Markdown: runsheet-markdown.ts, front matter `runsheet: 1`.
 * - PDF: an attachment, Runsheet_<date>_<HHMM>.json.
 * - PNG: an iTXt chunk with the keyword `lampstand-runsheet`.
 *
 * One file per service, named so one Sunday's services sort together:
 * Runsheet_2026-12-06_0600.md, …_0730.md, …_1030.md.
 */

import { longDate } from './checklist'
import { DOC_KINDS, DOC_OPEN_ACCEPT, type DocCodec } from './doc-file'
import { normalizeRunsheet, type Runsheet } from './runsheet'
import { markdownToRunsheet, runsheetToMarkdown } from './runsheet-markdown'
import { formatTime, wrap } from './runsheet-time'

/** The service time as a file name holds it: 24-hour, four figures ("0600", "1930"). */
export function serviceStamp(minutes: number): string {
  const m = wrap(Math.round(minutes))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`
}

/** 'Runsheet_2026-12-06_0600' */
export function runsheetBase(rs: Pick<Runsheet, 'date' | 'service'>): string {
  return `Runsheet_${rs.date || 'undated'}_${serviceStamp(rs.service)}`
}

/** "Sunday, 6 December 2026 · 6:00am": which runsheet it is, wherever one is named. */
export function runsheetLabel(rs: Pick<Runsheet, 'date' | 'service'>): string {
  const date = longDate(rs.date)
  return date ? `${date} · ${formatTime(rs.service)}` : formatTime(rs.service)
}

export const runsheetCodec: DocCodec<Runsheet> = {
  format: DOC_KINDS.runsheet.format,
  field: 'runsheet',
  /** Raise when the envelope changes shape; older apps then say "reload". */
  version: 1,
  versionFor: () => 1,
  normalize: normalizeRunsheet,
  markdownKey: DOC_KINDS.runsheet.markdownKey,
  toMarkdown: runsheetToMarkdown,
  fromMarkdown: markdownToRunsheet,
  fileBase: runsheetBase,
  linkKey: 'runsheet-file',
  pickerTypes: [{ description: 'Markdown runsheet', accept: { 'text/markdown': ['.md'] } }],
  openAccept: DOC_OPEN_ACCEPT,
  words: { ...DOC_KINDS.runsheet.words, creator: 'Lampstand Runsheet' },
  // "Opened the runsheet for Sunday, 6 December 2026 · 6:00am."
  label: runsheetLabel,
}
