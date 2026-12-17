/*
 * A one-store IndexedDB key-value helper. localStorage can only hold strings;
 * a FileSystemFileHandle has to go through structured clone, so the link to
 * the checklist's file lives here.
 */

const DB = 'tamil-worship-toolkit'
const STORE = 'kv'

let opening: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return opening
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const store = (await db()).transaction(STORE, mode).objectStore(STORE)
  return new Promise((resolve, reject) => {
    const req = fn(store)
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error)
  })
}

export const idbGet = <T>(key: string) => run<T | undefined>('readonly', (s) => s.get(key))
export const idbSet = (key: string, value: unknown) => run<void>('readwrite', (s) => s.put(value, key))
export const idbDelete = (key: string) => run<void>('readwrite', (s) => s.delete(key))
