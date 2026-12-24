// Saved replay clips, kept in this browser (IndexedDB, because clips are too big for localStorage).
import type { Clip } from '../game/recorder';
export type Saved = Clip & { id: number };
let db: Promise<IDBDatabase> | null = null;
const open = () => (db ??= new Promise((ok, no) => { const r = indexedDB.open('boostyard', 1); r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; }));
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('clips', mode), r = f(t.objectStore('clips')); t.oncomplete = () => ok(r.result as T); t.onerror = t.onabort = () => no(t.error); }); }
export const saveClip = (c: Clip) => run<number>('readwrite', (s) => s.add({ ...c }));
export const listClips = async (): Promise<Saved[]> => { try { return (await run<Saved[]>('readonly', (s) => s.getAll())).sort((a, b) => b.when - a.when); } catch { return []; } };
export const removeClip = (id: number) => run<void>('readwrite', (s) => s.delete(id));
export const renameClip = (c: Saved, name: string) => run<number>('readwrite', (s) => s.put({ ...c, name }));
export const clipSeconds = (c: Clip) => c.data.length / c.size / 60;
