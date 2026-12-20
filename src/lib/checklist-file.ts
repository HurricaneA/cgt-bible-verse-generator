/*
 * Editable exports, the way draw.io's "Include a copy of my diagram" works:
 * every PDF and PNG the MD checklist saves also carries the checklist itself,
 * so last week's file can be opened here again and edited.
 *
 * - PDF: a standard file attachment, MD-checklist_<date>.json, marked
 *   /AFRelationship /Source: the data the pages were drawn from.
 * - PNG: an iTXt chunk (UTF-8, so Tamil survives), which viewers ignore.
 *
 * Neither changes what's printed or shown. WhatsApp re-encodes images sent as
 * photos and loses the chunk; documents (the PDF, or a PNG sent as a document)
 * arrive byte for byte.
 */

import JSZip from 'jszip'
import { normalizeChecklist, type Checklist } from './checklist'
import { markdownToChecklist } from './checklist-markdown'

const FORMAT = 'md-checklist'
/**
 * Raise when the envelope changes shape; older apps then say "reload". 2 adds
 * chord sheets on songs, and is written only when a song has one.
 */
const VERSION = 2
const PNG_KEYWORD = 'md-checklist'

export const OPEN_ACCEPT =
  '.md,.markdown,.txt,.pdf,.png,.zip,.json,' +
  'text/markdown,text/plain,application/pdf,image/png,application/zip,application/json'

/** The same list, for the File System Access picker. */
export const OPEN_TYPES = [
  {
    description: 'MD checklist',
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

export type OpenFailure =
  /** Not a file this could ever hold a checklist. */
  | 'unsupported'
  /** A PDF/PNG/ZIP with no checklist inside: saved elsewhere, or before this existed. */
  | 'no-data'
  /** A JPEG/WebP/HEIC: a re-encoded photo, so the embedded copy is gone. */
  | 'photo'
  /** Saved by a newer version of the app than the one running. */
  | 'newer'
  | 'damaged'

export class ChecklistFileError extends Error {
  readonly reason: OpenFailure
  constructor(reason: OpenFailure) {
    super(`Could not open checklist: ${reason}`)
    this.reason = reason
  }
}

const enc = new TextEncoder()
const utf8 = new TextDecoder()
// Every byte maps to exactly one char, so string indexes are byte offsets.
const latin1 = new TextDecoder('latin1')

/* ---- the payload --------------------------------------------------------- */

/** The checklist as UTF-8 JSON, wrapped so it can be recognised and versioned. */
export function checklistPayload(c: Checklist): Uint8Array {
  const checklist = {
    ...c,
    // How the editor was folded isn't part of the checklist.
    sets: c.sets.map((s) => ({
      ...s,
      items: s.items.map((i) => (i.kind === 'song' ? { ...i, collapsed: undefined } : i)),
    })),
  }
  const v = c.sets.some((s) => s.items.some((i) => i.kind === 'song' && i.sheet)) ? 2 : 1
  return enc.encode(JSON.stringify({ format: FORMAT, v, app: 'Lampstand', checklist }))
}

type Found = Checklist | 'newer' | null

function fromPayload(bytes: Uint8Array): Found {
  let x: unknown
  try {
    x = JSON.parse(utf8.decode(bytes).replace(/^﻿/, ''))
  } catch {
    return null
  }
  const e = x as { format?: unknown; v?: unknown; checklist?: unknown } | null
  if (!e || e.format !== FORMAT) return null
  if (typeof e.v !== 'number' || e.v > VERSION) return 'newer'
  return normalizeChecklist(e.checklist)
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

/** Adds the checklist to a PNG as an uncompressed iTXt chunk, just before IEND. */
export async function embedInPng(png: Blob, payload: Uint8Array): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer())
  let iend = -1
  for (const chunk of pngChunks(bytes)) if (chunk.type === 'IEND') iend = chunk.at
  if (iend < 0) return png // not a PNG we understand: save it as it is

  // keyword, NUL, compression flag, method, language tag NUL, translated keyword NUL, text
  const keyword = enc.encode(PNG_KEYWORD)
  const data = new Uint8Array(keyword.length + 5 + payload.length)
  data.set(keyword)
  data.set(payload, keyword.length + 5)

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

async function fromPng(b: Uint8Array): Promise<Found> {
  for (const { type, data } of pngChunks(b)) {
    if (type !== 'iTXt') continue
    const k = data.indexOf(0)
    if (k < 0 || latin1.decode(data.subarray(0, k)) !== PNG_KEYWORD) continue
    const compressed = data[k + 1] === 1
    const language = data.indexOf(0, k + 3)
    const translated = language < 0 ? -1 : data.indexOf(0, language + 1)
    if (translated < 0) return null
    const text = data.subarray(translated + 1)
    return fromPayload(compressed ? await inflate(text) : text)
  }
  return null
}

/* ---- PDF ----------------------------------------------------------------- */

/**
 * Finds every embedded file stream and returns the first that holds a
 * checklist. Reads our own PDFs exactly, and still copes when another tool
 * has re-saved one (compressed the stream, or moved its length elsewhere).
 */
async function fromPdf(b: Uint8Array): Promise<Found> {
  const text = latin1.decode(b)
  let newer = false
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
    const found = fromPayload(data)
    if (found === 'newer') newer = true
    else if (found) return found
  }
  return newer ? 'newer' : null
}

/* ---- opening a file ------------------------------------------------------ */

type Kind = 'pdf' | 'png' | 'zip' | 'json' | 'text' | 'photo'

function sniff(b: Uint8Array): Kind | null {
  const head = latin1.decode(b.subarray(0, 1024))
  if (PNG_SIGNATURE.every((v, i) => b[i] === v)) return 'png'
  if (head.includes('%PDF-')) return 'pdf'
  if (head.startsWith('PK\x03\x04')) return 'zip'
  if (/^(﻿|ï»¿)?\s*\{/.test(head)) return 'json'
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  const webp = head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'
  const heic = head.slice(4, 8) === 'ftyp' && /^(heic|heix|mif1|msf1|avif)/.test(head.slice(8, 12))
  if (jpeg || webp || heic) return 'photo'
  // Text with no NUL bytes: the Markdown file Save writes, or one typed by hand.
  if (b.length && !b.subarray(0, 4096).includes(0)) return 'text'
  return null
}

async function extract(b: Uint8Array, kind: Kind): Promise<Found> {
  if (kind === 'png') return fromPng(b)
  if (kind === 'pdf') return fromPdf(b)
  if (kind === 'json') return fromPayload(b)
  if (kind === 'text') return markdownToChecklist(utf8.decode(b))
  return null
}

/** A ZIP of A4 pages: every page carries the whole checklist, so any one will do. */
async function fromZip(b: Uint8Array): Promise<{ found: Found; photos: boolean }> {
  const zip = await JSZip.loadAsync(b)
  const files = Object.values(zip.files)
    .filter((f) => !f.dir)
    .sort((a, z) => a.name.localeCompare(z.name, undefined, { numeric: true }))
  let newer = false
  let photos = false
  for (const f of files) {
    const inner = await f.async('uint8array')
    const kind = sniff(inner)
    if (kind === 'photo') photos = true
    if (!kind || kind === 'zip' || kind === 'photo') continue
    const found = await extract(inner, kind)
    if (found === 'newer') newer = true
    else if (found) return { found, photos }
  }
  return { found: newer ? 'newer' : null, photos }
}

export interface Opened {
  checklist: Checklist
  /** A Markdown checklist: Save can write straight back to it. Exports can't be. */
  editable: boolean
}

/** Reads a checklist from its Markdown file, a saved PDF or PNG, a ZIP of pages, or JSON. */
export async function openChecklistFile(file: File): Promise<Opened> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = sniff(bytes)
  if (!kind) throw new ChecklistFileError('unsupported')
  if (kind === 'photo') throw new ChecklistFileError('photo')

  let found: Found
  try {
    if (kind === 'zip') {
      const zip = await fromZip(bytes)
      if (!zip.found && zip.photos) throw new ChecklistFileError('photo')
      found = zip.found
    } else {
      found = await extract(bytes, kind)
    }
  } catch (e) {
    if (e instanceof ChecklistFileError) throw e
    throw new ChecklistFileError('damaged')
  }

  if (found === 'newer') throw new ChecklistFileError('newer')
  if (!found) throw new ChecklistFileError(kind === 'json' ? 'damaged' : 'no-data')
  return { checklist: found, editable: kind === 'text' }
}
