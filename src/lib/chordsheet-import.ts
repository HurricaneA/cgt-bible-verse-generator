/*
 * The page's side of chordsheet import: one worker, made on first use and kept,
 * reading PDFs one at a time. Nothing leaves the device: the PDF is read in the
 * browser by Sengine's converter.
 */

import type { ImportedSheet } from './chordsheet-engine'
import type { WorkerReply, WorkerRequest } from './chordsheet-import.worker'

export type { ImportedSheet } from './chordsheet-engine'

export type ImportFailure = 'not-pdf' | 'offline' | 'no-lyrics' | 'unreadable'

export class ChordsheetImportError extends Error {
  readonly reason: ImportFailure
  constructor(reason: ImportFailure) {
    super(reason)
    this.reason = reason
  }
}

/** What went wrong, in terms of what to do next. */
export const IMPORT_ERRORS: Record<ImportFailure, string> = {
  'not-pdf': 'That isn’t a PDF. Choose the chord sheet’s PDF.',
  offline: 'Couldn’t load the chord sheet reader. Check the connection and try again.',
  'no-lyrics':
    'No lyrics found in that PDF. It may be a scanned picture; use a sheet saved as PDF from Word.',
  unreadable: 'That PDF couldn’t be read. Try saving it again as a PDF.',
}

export const PDF_ACCEPT = '.pdf,application/pdf'

let worker: Worker | null = null
let next = 0
const pending = new Map<number, (r: WorkerReply) => void>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./chordsheet-import.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<WorkerReply>) => {
    pending.get(e.data.id)?.(e.data)
    pending.delete(e.data.id)
  }
  worker.onerror = () => {
    // The worker itself failed to start: answer everyone and start afresh next time.
    for (const [id, resolve] of pending) resolve({ id, ok: false, reason: 'offline' })
    pending.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

export function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

/** Reads one chordsheet PDF. Throws a ChordsheetImportError. */
export async function importChordsheet(file: File): Promise<ImportedSheet> {
  const bytes = await file.arrayBuffer()
  const head = new Uint8Array(bytes, 0, Math.min(5, bytes.byteLength))
  if (String.fromCharCode(...head) !== '%PDF-') throw new ChordsheetImportError('not-pdf')
  const id = ++next
  const reply = await new Promise<WorkerReply>((resolve) => {
    pending.set(id, resolve)
    const request: WorkerRequest = { id, name: file.name, bytes }
    getWorker().postMessage(request, [bytes])
  })
  if (!reply.ok) throw new ChordsheetImportError(reply.reason)
  return reply.sheet
}
