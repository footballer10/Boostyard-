// Online leaderboards. Everything here may fail quietly: the game works without them.
export interface Row { name: string; score: number }
const id = () => { try { let p = localStorage.getItem('boostyard.board'); if (!p) localStorage.setItem('boostyard.board', (p = Array.from({ length: 12 }, () => Math.floor(Math.random() * 36).toString(36)).join(''))); return p; } catch { return ''; } };
export async function topScores(board: string): Promise<Row[] | null> { try { const r = await fetch(`api/scores?board=${encodeURIComponent(board)}`, { signal: AbortSignal.timeout(5000) }); return r.ok ? ((await r.json()) as { rows: Row[] }).rows : null; } catch { return null; } }
export function sendScore(board: string, name: string, score: number) { const p = id(); if (p && score > 0) void fetch('api/scores', { method: 'POST', body: JSON.stringify({ board, id: p, name, score }) }).catch(() => {}); }
