/*
 * A chordsheet PDF → a chord sheet, with Sengine's own converter (vendored in
 * src/vendor/sengine): glyphs out of the PDF, rows, row kinds, then lyric lines
 * with each chord anchored to the syllable it sat over, and the key read from
 * the sheet or detected from its chords. The same pipeline as Sengine's
 * `pnpm ingest`, without the file system.
 *
 * Runs only inside chordsheet-import.worker.ts: mupdf is a 10 MB WASM module.
 */

import { extractLines } from '../vendor/sengine/ingest/extract/pdf.ts'
import { buildRows } from '../vendor/sengine/ingest/layout/rows.ts'
import { classifyRows } from '../vendor/sengine/ingest/layout/classify.ts'
import { assemble } from '../vendor/sengine/ingest/layout/assemble.ts'
import { buildSong, slugify, titleFromStem } from '../vendor/sengine/ingest/emit/song.ts'

export interface ImportedLine {
  text: string
  chords: { offset: number; chord: string }[]
}

export interface ImportedSheet {
  /** From the file name, the way Sengine titles its songs. */
  title: string
  /** The Tamil title printed on the sheet, when it has one. */
  titleTamil?: string
  /** '' when the sheet states none and the chords don't settle one. */
  key: string
  sections: { name: string; lines: ImportedLine[] }[]
  /** What the converter couldn't read, in its words: worth a look. */
  review?: string
}

export class NoLyricsError extends Error {}

export function convertChordsheet(bytes: Uint8Array, fileName: string): ImportedSheet {
  const stem = fileName.replace(/\.pdf$/i, '')
  const assembled = assemble(classifyRows(buildRows(extractLines(bytes).lines)))
  const song = buildSong({
    id: slugify(stem) || 'song',
    title: titleFromStem(stem),
    source: fileName,
    sourceSha256: '',
    assembled,
  })
  const sections = song.sections
    .map((s) => ({
      name: s.name,
      lines: s.lines.map((l) => ({ text: l.text, chords: l.chords.map((c) => ({ ...c })) })),
    }))
    .filter((s) => s.lines.length > 0)
  if (sections.length === 0) throw new NoLyricsError()
  const { meta } = song
  return {
    title: meta.title,
    ...(meta.titleTamil ? { titleTamil: meta.titleTamil } : {}),
    key: meta.key ?? '',
    sections,
    ...(meta.review ? { review: meta.review } : {}),
  }
}
