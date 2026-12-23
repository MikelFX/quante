// Content Creator — the piece somebody is putting together, kept in this browser for a day: signing in
// on the way, an expired sign-in or a closed page loses nothing. The words are in localStorage, the
// picked files themselves in IndexedDB. The consent is never kept; it is given with every piece.
// Forgotten once the piece is ordered and on signing out (a shared computer).
import type { FormatId, OutputKind } from '@/lib/creator/model'

const WORDS = 'creator:piece:v1'
const DB = 'creator-piece'
const DAY = 86_400_000

export interface PieceDraft { intent: string; format: FormatId; kind: OutputKind; seconds: number; slides: number; language: 'cs' | 'en' | 'sk' | 'de'; design: string; /** How many files belong to it. */ files: number }
/** `path`: uploaded already (still in our storage), nothing to send again. */
export interface PieceFile { file: File; path?: string; duration?: number }

export function keepPiece(d: PieceDraft) { try { localStorage.setItem(WORDS, JSON.stringify({ at: Date.now(), ...d })) } catch {} }
export function keptPiece(): PieceDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(WORDS) ?? 'null') as (PieceDraft & { at: number }) | null
    if (d && Date.now() - d.at < DAY) return d
  } catch {}
  forgetPiece()
  return null
}

function files<T>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    try {
      const open = indexedDB.open(DB, 1)
      open.onupgradeneeded = () => open.result.createObjectStore('files')
      open.onerror = () => done(null)
      open.onsuccess = () => {
        const tx = open.result.transaction('files', mode)
        const r = ask(tx.objectStore('files'))
        tx.oncomplete = () => { open.result.close(); done(r.result) }
        tx.onerror = tx.onabort = () => { open.result.close(); done(null) }
      }
    } catch { done(null) }
  })
}
export const keepFiles = (list: PieceFile[]) => files('readwrite', (s) => s.put(list, 'now'))
export const keptFiles = async (): Promise<PieceFile[]> => (await files('readonly', (s) => s.get('now') as IDBRequest<PieceFile[]>)) ?? []

export function forgetPiece() {
  try { localStorage.removeItem(WORDS); indexedDB.deleteDatabase(DB) } catch {}
}
