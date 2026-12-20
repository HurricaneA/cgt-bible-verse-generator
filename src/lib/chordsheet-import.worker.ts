/*
 * Reads chordsheet PDFs off the main thread. The converter (and mupdf's WASM
 * with it) is imported on the first request, so a failed download is an answer
 * the page can explain, not a worker that never starts.
 */

import type { ImportedSheet } from './chordsheet-engine'

export type WorkerRequest = { id: number; name: string; bytes: ArrayBuffer }
export type WorkerReply =
  | { id: number; ok: true; sheet: ImportedSheet }
  | { id: number; ok: false; reason: 'offline' | 'no-lyrics' | 'unreadable' }

let engine: Promise<typeof import('./chordsheet-engine')> | null = null

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const { id, name, bytes } = e.data
  const reply = (r: WorkerReply) => self.postMessage(r)
  let mod: typeof import('./chordsheet-engine')
  try {
    engine ??= import('./chordsheet-engine')
    mod = await engine
  } catch {
    engine = null // try the download again next time
    return reply({ id, ok: false, reason: 'offline' })
  }
  try {
    reply({ id, ok: true, sheet: mod.convertChordsheet(new Uint8Array(bytes), name) })
  } catch (err) {
    reply({ id, ok: false, reason: err instanceof mod.NoLyricsError ? 'no-lyrics' : 'unreadable' })
  }
}
