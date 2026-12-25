// Your best time-trial runs, kept in this browser as packed clips. About 10 to 30 KB each.
import type { Clip } from '../game/recorder';
import { packClip, unpackClip } from '../net/clipshare';
import { safeStore } from './dom';
const key = (id: string) => `boostyard.ghost.${id}`, mem = new Map<string, Clip>();
export async function saveGhost(id: string, c: Clip) { mem.set(id, c); try { const a = await packClip(c); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); safeStore(key(id), btoa(s)); } catch { /* the ghost still works until the page closes */ } }
export async function loadGhost(id: string): Promise<Clip | null> { const m = mem.get(id); if (m) return m; const s = safeStore(key(id)); if (!s) return null; try { const c = await unpackClip(Uint8Array.from(atob(s), (x) => x.charCodeAt(0))); mem.set(id, c); return c; } catch { return null; } }
