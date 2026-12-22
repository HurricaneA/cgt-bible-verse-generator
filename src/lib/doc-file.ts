/*
 * Documents as files: what every Lampstand document (the MD checklist, the
 * runsheet) shares for saving, exporting and opening again. Each kind of
 * document brings a codec (its name, versions, Markdown, file names); the
 * machinery here is the same for all of them.
 *
 * Editable exports, the way draw.io's "Include a copy of my diagram" works:
 * every PDF and PNG a tool saves also carries the document itself, so last
 * week's file can be opened here again and edited.
 *
 * - PDF: a standard file attachment, <name>.json, marked /AFRelationship
 *   /Source: the data the pages were drawn from.
 * - PNG: an iTXt chunk (UTF-8, so Tamil survives), which viewers ignore. Its
 *   keyword is the codec's format.
 *
 * Neither changes what's printed or shown. WhatsApp re-encodes images sent as
 * photos and loses the chunk; documents (the PDF, or a PNG sent as a document)
 * arrive byte for byte.
 *
 * The data itself is a JSON envelope, {format, v, app, <field>}, so a file
 * says which tool it belongs to and which version wrote it.
 */

import JSZip from 'jszip'
import { buildPdf } from './pdf'
import { readFrontMatter } from './markdown-text'
import type { SheetLayout } from './render-text'

/* ---- the codec ----------------------------------------------------------- */

export interface PickerType {
  description: string
  accept: Record<string, string[]>
}

/** How a kind of document is named in messages. */
export interface DocWords {
  /** 'checklist', 'runsheet': "There's no checklist in that file." */
  noun: string
  /** The tab it's edited in: 'MD checklist'. */
  tool: string
  /** The PDF's /Creator: 'MD checklist'. */
  creator: string
}

export interface DocCodec<T> {
  /** Envelope `format` and PNG iTXt keyword: 'md-checklist' | 'lampstand-runsheet' */
  format: string
  /** JSON envelope field holding the doc: 'checklist' | 'runsheet' */
  field: string
  /** Newest envelope version this app reads */
  version: number
  /** Envelope version to write for this doc (checklist: 2 if a song has a sheet, else 1) */
  versionFor(doc: T): number
  /** Editor-only state stripped before embedding (checklist: song.collapsed) */
  toPayload?(doc: T): unknown
  normalize(json: unknown): T | null
  /** Front-matter key that marks this kind's Markdown: 'md-checklist' | 'runsheet' */
  markdownKey: string
  toMarkdown(doc: T): string
  fromMarkdown(text: string): T | null | 'newer'
  /** 'MD-checklist_2026-12-20' */
  fileBase(doc: T): string
  /** IndexedDB key for the linked file handle: checklist keeps 'md-checklist-file' */
  linkKey: string
  pickerTypes: PickerType[]
  /** <input accept> string */
  openAccept: string
  /** Words for messages: { noun: 'checklist', tool: 'MD checklist', creator: 'MD checklist' } */
  words: DocWords
  /** The open picker's types; by default every file a tool saves, under `words.tool`. */
  openTypes?: PickerType[]
  /** Which one it is, for "Opened the checklist for Sunday, 20 December 2026." */
  label?(doc: T): string
}

/** Any codec, whatever it holds: for the lists of kinds a page can recognise. */
export type AnyCodec = DocCodec<any>

/** A kind of document by its marks alone: enough to say whose file it is. */
export interface DocKind {
  /** Envelope `format` and PNG keyword. */
  format: string
  /** Front-matter key of its Markdown. */
  markdownKey: string
  words: Pick<DocWords, 'noun' | 'tool'>
}

/**
 * Every kind of document Lampstand writes, so that any page knows another
 * tool's file when it sees one ("That's a runsheet. Open it in the Runsheet
 * tab.") even without that tool's codec. A codec's marks and words match its
 * entry here.
 */
export const DOC_KINDS = {
  checklist: { format: 'md-checklist', markdownKey: 'md-checklist', words: { noun: 'checklist', tool: 'MD checklist' } },
  runsheet: { format: 'lampstand-runsheet', markdownKey: 'runsheet', words: { noun: 'runsheet', tool: 'Runsheet' } },
} as const satisfies Record<string, DocKind>

const KINDS: readonly DocKind[] = Object.values(DOC_KINDS)

/** Everything a tool saves, for a plain <input type=file>. */
export const DOC_OPEN_ACCEPT =
  '.md,.markdown,.txt,.pdf,.png,.zip,.json,' +
  'text/markdown,text/plain,application/pdf,image/png,application/zip,application/json'

/** The same list, for the File System Access open picker. */
export function docOpenTypes(description: string): PickerType[] {
  return [
    {
      description,
      accept: {
        'text/markdown': ['.md', '.markdown'],
        'text/plain': ['.txt'],
        'application/pdf': ['.pdf'],
        'image/png': ['.png'],
        'application/zip': ['.zip'],
        'application/json': ['.json'],
      },
    },
  ]
}

/** The open picker's types for a codec. */
export const openTypesFor = (codec: AnyCodec) => codec.openTypes ?? docOpenTypes(codec.words.tool)

/** The Markdown file Save writes: 'MD-checklist_2026-12-20.md'. */
export const docMarkdownName = <T>(codec: DocCodec<T>, doc: T) => `${codec.fileBase(doc)}.md`

/* ---- failures ------------------------------------------------------------ */

export type OpenFailure =
  /** Not a file this could ever hold a document. */
  | 'unsupported'
  /** A PDF/PNG/ZIP with no document inside: saved elsewhere, or before this existed. */
  | 'no-data'
  /** A JPEG/WebP/HEIC: a re-encoded photo, so the embedded copy is gone. */
  | 'photo'
  /** Saved by a newer version of the app than the one running. */
  | 'newer'
  | 'damaged'
  /** A document of another tool's (a runsheet opened in the MD checklist). */
  | 'other-tool'

export class DocFileError extends Error {
  readonly reason: OpenFailure
  /** For 'other-tool': whose file it is. */
  readonly other?: DocKind['words']
  constructor(reason: OpenFailure, noun = 'document', other?: DocKind['words']) {
    super(`Could not open ${noun}: ${reason}`)
    this.reason = reason
    this.other = other
  }
}

const enc = new TextEncoder()
const utf8 = new TextDecoder()
// Every byte maps to exactly one char, so string indexes are byte offsets.
const latin1 = new TextDecoder('latin1')

/* ---- the payload --------------------------------------------------------- */

/** The document as UTF-8 JSON, wrapped so it can be recognised and versioned. */
export function docPayload<T>(codec: DocCodec<T>, doc: T): Uint8Array {
  return enc.encode(
    JSON.stringify({
      format: codec.format,
      v: codec.versionFor(doc),
      app: 'Lampstand',
      [codec.field]: codec.toPayload ? codec.toPayload(doc) : doc,
    }),
  )
}

/**
 * What a file held: a document of one of the codecs asked for, one saved by a
 * newer version, another tool's document, or nothing recognisable.
 */
type Found = { doc: unknown; codec: AnyCodec } | 'newer' | { other: DocKind } | null

/** Whether a format belongs to a codec asked for, or to another known kind. */
const knownFormat = (format: unknown, codecs: AnyCodec[]) =>
  codecs.some((c) => c.format === format) || KINDS.some((k) => k.format === format)

function fromPayload(bytes: Uint8Array, codecs: AnyCodec[]): Found {
  let x: unknown
  try {
    x = JSON.parse(utf8.decode(bytes).replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
  const e = x as Record<string, unknown> | null
  if (!e) return null
  const codec = codecs.find((c) => c.format === e.format)
  if (!codec) {
    const other = KINDS.find((k) => k.format === e.format)
    return other ? { other } : null
  }
  if (typeof e.v !== 'number' || e.v > codec.version) return 'newer'
  const doc = codec.normalize(e[codec.field])
  return doc ? { doc, codec } : null
}

/** The better of two finds: a document, then a newer version's, then another tool's. */
function better(a: Found, b: Found): Found {
  const rank = (f: Found) => (f === null ? 0 : f === 'newer' ? 2 : 'other' in f ? 1 : 3)
  return rank(b) > rank(a) ? b : a
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/* ---- PNG ----------------------------------------------------------------- */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

let crcTable: Uint32Array | null = null

function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

interface Chunk {
  type: string
  /** Offset of the chunk's length field. */
  at: number
  data: Uint8Array
}

function* pngChunks(b: Uint8Array): Generator<Chunk> {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let at = PNG_SIGNATURE.length
  while (at + 12 <= b.length) {
    const length = view.getUint32(at)
    const start = at + 8
    if (start + length + 4 > b.length) return // truncated
    const type = latin1.decode(b.subarray(at + 4, at + 8))
    yield { type, at, data: b.subarray(start, start + length) }
    if (type === 'IEND') return
    at = start + length + 4
  }
}

/** Adds a payload to a PNG as an uncompressed iTXt chunk named `keyword`, just before IEND. */
export async function embedInPng(png: Blob, payload: Uint8Array, keyword: string): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer())
  let iend = -1
  for (const chunk of pngChunks(bytes)) if (chunk.type === 'IEND') iend = chunk.at
  if (iend < 0) return png // not a PNG we understand: save it as it is

  // keyword, NUL, compression flag, method, language tag NUL, translated keyword NUL, text
  const key = enc.encode(keyword)
  const data = new Uint8Array(key.length + 5 + payload.length)
  data.set(key)
  data.set(payload, key.length + 5)

  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length)
  chunk.set(enc.encode('iTXt'), 4)
  chunk.set(data, 8)
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)))

  return new Blob([bytes.subarray(0, iend), chunk, bytes.subarray(iend)] as BlobPart[], {
    type: 'image/png',
  })
}

async function fromPng(b: Uint8Array, codecs: AnyCodec[]): Promise<Found> {
  for (const { type, data } of pngChunks(b)) {
    if (type !== 'iTXt') continue
    const k = data.indexOf(0)
    if (k < 0) continue
    const keyword = latin1.decode(data.subarray(0, k))
    if (!knownFormat(keyword, codecs)) continue
    const compressed = data[k + 1] === 1
    const language = data.indexOf(0, k + 3)
    const translated = language < 0 ? -1 : data.indexOf(0, language + 1)
    if (translated < 0) return null
    const text = data.subarray(translated + 1)
    return fromPayload(compressed ? await inflate(text) : text, codecs)
  }
  return null
}

/* ---- PDF ----------------------------------------------------------------- */

/**
 * Finds every embedded file stream and returns the first that holds a
 * document. Reads our own PDFs exactly, and still copes when another tool
 * has re-saved one (compressed the stream, or moved its length elsewhere).
 */
async function fromPdf(b: Uint8Array, codecs: AnyCodec[]): Promise<Found> {
  const text = latin1.decode(b)
  let best: Found = null
  for (const m of text.matchAll(/\/Type\s*\/EmbeddedFile\b/g)) {
    const from = m.index ?? 0
    const keyword = text.indexOf('stream', from)
    if (keyword < 0) continue
    const dict = text.slice(Math.max(0, text.lastIndexOf('obj', from)), keyword)

    let start = keyword + 'stream'.length
    if (text[start] === '\r') start++
    if (text[start] === '\n') start++
    // A direct length only: "/Length 12 0 R" points at another object.
    const length = /\/Length\s+(\d+)(?!\d)(?!\s+\d+\s+R)/.exec(dict)
    let end = length ? start + Number(length[1]) : text.indexOf('endstream', start)
    if (end < start || end > b.length) continue
    if (!length) {
      // Exactly one end-of-line belongs to "endstream"; compressed data can
      // itself end in a 0x0A byte.
      if (text[end - 1] === '\n') end--
      if (text[end - 1] === '\r') end--
    }

    let data = b.subarray(start, end)
    if (/\/Filter\s*\[?\s*\/FlateDecode/.test(dict)) {
      try {
        data = await inflate(data)
      } catch {
        continue
      }
    }
    const found = fromPayload(data, codecs)
    if (found && found !== 'newer' && 'doc' in found) return found
    best = better(best, found)
  }
  return best
}

/* ---- Markdown ------------------------------------------------------------ */

/** The keys of a Markdown file's YAML front matter (lower-cased), read the way the codecs read it. */
function frontMatterKeys(md: string): Set<string> {
  const lines = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  return new Set(readFrontMatter(lines).meta.keys())
}

/**
 * The codec whose key the front matter names. A key of another known kind is
 * that tool's file. With neither (no front matter, or a list typed by hand),
 * the page's own codec, the first: its reader is forgiving.
 */
function fromMarkdown(md: string, codecs: AnyCodec[]): Found {
  const keys = frontMatterKeys(md)
  const named = codecs.find((c) => keys.has(c.markdownKey.toLowerCase()))
  if (!named) {
    const other = KINDS.find((k) => keys.has(k.markdownKey))
    if (other) return { other }
  }
  const codec = named ?? codecs[0]
  const doc = codec.fromMarkdown(md)
  if (doc === 'newer') return 'newer'
  return doc ? { doc, codec } : null
}

/* ---- opening a file ------------------------------------------------------ */

type Kind = 'pdf' | 'png' | 'zip' | 'json' | 'text' | 'photo'

function sniff(b: Uint8Array): Kind | null {
  const head = latin1.decode(b.subarray(0, 1024))
  if (PNG_SIGNATURE.every((v, i) => b[i] === v)) return 'png'
  if (head.includes('%PDF-')) return 'pdf'
  if (head.startsWith('PK\x03\x04')) return 'zip'
  // A byte-order mark, as UTF-16 or as its UTF-8 bytes read one per char.
  if (/^(\uFEFF|\u00EF\u00BB\u00BF)?\s*\{/.test(head)) return 'json'
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  const webp = head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'
  const heic = head.slice(4, 8) === 'ftyp' && /^(heic|heix|mif1|msf1|avif)/.test(head.slice(8, 12))
  if (jpeg || webp || heic) return 'photo'
  // Text with no NUL bytes: the Markdown file Save writes, or one typed by hand.
  if (b.length && !b.subarray(0, 4096).includes(0)) return 'text'
  return null
}

async function extract(b: Uint8Array, kind: Kind, codecs: AnyCodec[]): Promise<Found> {
  if (kind === 'png') return fromPng(b, codecs)
  if (kind === 'pdf') return fromPdf(b, codecs)
  if (kind === 'json') return fromPayload(b, codecs)
  if (kind === 'text') return fromMarkdown(utf8.decode(b), codecs)
  return null
}

/** A ZIP of pages: every page carries the whole document, so any one will do. */
async function fromZip(b: Uint8Array, codecs: AnyCodec[]): Promise<{ found: Found; photos: boolean }> {
  const zip = await JSZip.loadAsync(b)
  const files = Object.values(zip.files)
    .filter((f) => !f.dir)
    .sort((a, z) => a.name.localeCompare(z.name, undefined, { numeric: true }))
  let best: Found = null
  let photos = false
  for (const f of files) {
    const inner = await f.async('uint8array')
    const kind = sniff(inner)
    if (kind === 'photo') photos = true
    if (!kind || kind === 'zip' || kind === 'photo') continue
    const found = await extract(inner, kind, codecs)
    if (found && found !== 'newer' && 'doc' in found) return { found, photos }
    best = better(best, found)
  }
  return { found: best, photos }
}

export interface OpenedDoc<T = unknown> {
  doc: T
  /** Which kind it is: one of the codecs asked for. */
  codec: DocCodec<T>
  /** A Markdown file: Save can write straight back to it. Exports can't be. */
  editable: boolean
}

/**
 * Reads a document from its Markdown file, a saved PDF or PNG, a ZIP of
 * pages, or JSON, as whichever of `codecs` it belongs to. The first codec is
 * the page's own: Markdown whose front matter names no known kind is read as
 * it. Throws a DocFileError when there's nothing to open, with 'other-tool'
 * (and the other kind's words) for a known kind that isn't in `codecs`.
 */
export async function openDocFile(file: File, codecs: AnyCodec[]): Promise<OpenedDoc<unknown>> {
  const noun = codecs[0]?.words.noun
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = sniff(bytes)
  if (!kind) throw new DocFileError('unsupported', noun)
  if (kind === 'photo') throw new DocFileError('photo', noun)

  let found: Found
  try {
    if (kind === 'zip') {
      const zip = await fromZip(bytes, codecs)
      if (!zip.found && zip.photos) throw new DocFileError('photo', noun)
      found = zip.found
    } else {
      found = await extract(bytes, kind, codecs)
    }
  } catch (e) {
    if (e instanceof DocFileError) throw e
    throw new DocFileError('damaged', noun)
  }

  if (found === 'newer') throw new DocFileError('newer', noun)
  if (!found) throw new DocFileError(kind === 'json' ? 'damaged' : 'no-data', noun)
  if ('other' in found) throw new DocFileError('other-tool', noun, found.other.words)
  return { doc: found.doc, codec: found.codec, editable: kind === 'text' }
}

/* ---- exporting ----------------------------------------------------------- */

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image'))), 'image/png'),
  )

/**
 * A layout as one PDF carrying the document as an attachment, so it opens
 * here again. Pages are painted and encoded one at a time to keep memory flat
 * on phones.
 */
export async function exportPdf<T>(
  codec: DocCodec<T>,
  doc: T,
  layout: SheetLayout,
  scale: number,
  opts: {
    /** The document's title in the PDF's info. */
    title: string
    /** The file name without its extension; the doc's own by default. */
    base?: string
    /** What the attachment is, shown in a reader's attachments panel. */
    description?: string
    /** In points; A4 portrait by default. */
    pageSize?: { width: number; height: number }
  },
): Promise<File> {
  const base = opts.base ?? codec.fileBase(doc)
  const { noun, tool, creator } = codec.words
  const pdf = await buildPdf(
    layout.pageCount,
    (i) => layout.paint(i, scale),
    opts.title,
    {
      name: `${base}.json`,
      mime: 'application/json',
      description: opts.description ?? `The editable ${noun}. Open this PDF in the ${tool} to keep editing it.`,
      data: docPayload(codec, doc),
    },
    { pageSize: opts.pageSize, creator },
  )
  return new File([pdf], `${base}.pdf`, { type: 'application/pdf' })
}

/**
 * A layout as PNGs, one per page, `<base>_<suffix>[-p2].png`. Each page
 * carries the whole document, so any one is enough to open it again.
 */
export async function exportPngs<T>(
  codec: DocCodec<T>,
  doc: T,
  layout: SheetLayout,
  scale: number,
  opts: { suffix: string; base?: string },
): Promise<File[]> {
  const base = opts.base ?? codec.fileBase(doc)
  const payload = docPayload(codec, doc)
  const files: File[] = []
  for (let i = 0; i < layout.pageCount; i++) {
    const canvas = layout.paint(i, scale)
    const blob = await embedInPng(await toBlob(canvas), payload, codec.format)
    canvas.width = 0
    canvas.height = 0
    const page = layout.pageCount > 1 ? `-p${i + 1}` : ''
    files.push(new File([blob], `${base}_${opts.suffix}${page}.png`, { type: 'image/png' }))
  }
  return files
}

export function canShareFiles(files?: File[]): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false
  const probe = files ?? [new File([new Uint8Array([0])], 'probe.pdf', { type: 'application/pdf' })]
  try {
    return navigator.canShare({ files: probe })
  } catch {
    return false
  }
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** One file downloads as itself; several arrive as one ZIP. */
export async function downloadFiles(files: File[], zipName: string) {
  if (files.length === 1) return save(files[0], files[0].name)
  const zip = new JSZip()
  files.forEach((f) => zip.file(f.name, f))
  save(await zip.generateAsync({ type: 'blob' }), zipName)
}
