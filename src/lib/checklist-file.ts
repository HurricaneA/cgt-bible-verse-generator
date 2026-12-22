/*
 * The MD checklist as a document file: its codec for the shared machinery in
 * doc-file.ts (Save's Markdown, the editable copy inside every PDF and PNG
 * export, Open), and the checklist's own names for it.
 *
 * - Markdown: checklist-markdown.ts, front matter `md-checklist: 1`.
 * - PDF: an attachment, MD-checklist_<date>.json.
 * - PNG: an iTXt chunk with the keyword `md-checklist`.
 */

import { longDate, normalizeChecklist, type Checklist } from './checklist'
import { checklistToMarkdown, markdownToChecklist } from './checklist-markdown'
import {
  DOC_KINDS,
  DOC_OPEN_ACCEPT,
  DocFileError,
  docOpenTypes,
  docPayload,
  embedInPng as embedDocInPng,
  openDocFile,
  type DocCodec,
  type DocKind,
  type OpenFailure,
} from './doc-file'

export type { OpenFailure }

/** Names say what the file is and which Sunday, so a folder of them sorts. */
export function baseName(c: Checklist) {
  return `MD-checklist_${c.date || 'undated'}`
}

const hasSheet = (c: Checklist) => c.sets.some((s) => s.items.some((i) => i.kind === 'song' && i.sheet))

export const checklistCodec: DocCodec<Checklist> = {
  format: DOC_KINDS.checklist.format,
  field: 'checklist',
  /**
   * Raise when the envelope changes shape; older apps then say "reload". 2 adds
   * chord sheets on songs, and is written only when a song has one.
   */
  version: 2,
  versionFor: (c) => (hasSheet(c) ? 2 : 1),
  // How the editor was folded isn't part of the checklist.
  toPayload: (c) => ({
    ...c,
    sets: c.sets.map((s) => ({
      ...s,
      items: s.items.map((i) => (i.kind === 'song' ? { ...i, collapsed: undefined } : i)),
    })),
  }),
  normalize: normalizeChecklist,
  markdownKey: DOC_KINDS.checklist.markdownKey,
  toMarkdown: checklistToMarkdown,
  fromMarkdown: markdownToChecklist,
  fileBase: baseName,
  // Kept from before documents were shared, so existing links survive.
  linkKey: 'md-checklist-file',
  pickerTypes: [{ description: 'Markdown checklist', accept: { 'text/markdown': ['.md'] } }],
  openAccept: DOC_OPEN_ACCEPT,
  words: { ...DOC_KINDS.checklist.words, creator: 'MD checklist' },
  label: (c) => longDate(c.date),
}

export const OPEN_ACCEPT = checklistCodec.openAccept

/** The same list, for the File System Access picker. */
export const OPEN_TYPES = docOpenTypes(checklistCodec.words.tool)

export class ChecklistFileError extends DocFileError {
  constructor(reason: OpenFailure, other?: DocKind['words']) {
    super(reason, 'checklist', other)
  }
}

/* ---- the payload --------------------------------------------------------- */

/** The checklist as UTF-8 JSON, wrapped so it can be recognised and versioned. */
export function checklistPayload(c: Checklist): Uint8Array {
  return docPayload(checklistCodec, c)
}

/** Adds the checklist to a PNG as an uncompressed iTXt chunk, just before IEND. */
export function embedInPng(png: Blob, payload: Uint8Array): Promise<Blob> {
  return embedDocInPng(png, payload, checklistCodec.format)
}

/* ---- opening a file ------------------------------------------------------ */

export interface Opened {
  checklist: Checklist
  /** A Markdown checklist: Save can write straight back to it. Exports can't be. */
  editable: boolean
}

/** Reads a checklist from its Markdown file, a saved PDF or PNG, a ZIP of pages, or JSON. */
export async function openChecklistFile(file: File): Promise<Opened> {
  try {
    const { doc, editable } = await openDocFile(file, [checklistCodec])
    return { checklist: doc as Checklist, editable }
  } catch (e) {
    if (e instanceof DocFileError) throw new ChecklistFileError(e.reason, e.other)
    throw e
  }
}
