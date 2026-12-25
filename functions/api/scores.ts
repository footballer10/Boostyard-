// Leaderboards. GET /api/scores?board=daily:2026-12-24  ->  { rows: [{ name, score }] }
// POST { board, id, name, score }. Needs a D1 database bound as DB; without one it answers 503 and the game carries on.
interface Env { DB?: { prepare(q: string): { bind(...a: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> }; run(): Promise<unknown> } } }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const BOARD = /^((daily|shot):\d{4}-\d{2}-\d{2}|endless|trial:(lap|weave|hairpins|wave|overtop|hops|ladder|tour))$/, MAX: Record<string, number> = { daily: 20000, shot: 1000, endless: 500, trial: 600000 };
// Time trials store milliseconds, so lower is better, and times nobody can drive are refused.
const quick = (board: string) => board.startsWith('trial:');
export const FLOOR: Record<string, number> = { lap: 6700, weave: 10100, hairpins: 11300, wave: 8300, overtop: 11200, hops: 7100, ladder: 7800, tour: 13700 };
let ready = false;
async function db(env: Env) {
  if (!env.DB) return null;
  if (!ready) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS scores (board TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (board, id))').run(); ready = true; }
  return env.DB;
}
export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  const board = new URL(request.url).searchParams.get('board') || ''; if (!BOARD.test(board)) return json({ error: 'board' }, 400);
  try { const d = await db(env); if (!d) return json({ error: 'off' }, 503); const r = await d.prepare(`SELECT name, score FROM scores WHERE board = ? ORDER BY score ${quick(board) ? 'ASC' : 'DESC'}, at ASC LIMIT 20`).bind(board).all(); return json({ rows: r.results }); } catch { return json({ error: 'db' }, 500); }
};
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  let b: Record<string, unknown>; try { const t = await request.text(); if (t.length > 500) return json({ error: 'size' }, 413); b = JSON.parse(t); } catch { return json({ error: 'json' }, 400); }
  const board = String(b.board || ''), id = String(b.id || ''), name = String(b.name || '').replace(/[^\p{L}\p{N} _.'!-]/gu, '').trim().slice(0, 16) || 'Player', score = Math.round(Number(b.score));
  if (!BOARD.test(board) || !/^[a-z0-9]{8,24}$/.test(id) || !(score > 0) || score > MAX[board.split(':')[0]]) return json({ error: 'data' }, 400);
  if (quick(board) && score < FLOOR[board.split(':')[1]]) return json({ error: 'data' }, 400);
  const day = quick(board) ? '' : board.split(':')[1]; if (day && !(Math.abs(Date.parse(day) - Date.now()) <= 2 * 864e5)) return json({ error: 'day' }, 400);
  try {
    const d = await db(env); if (!d) return json({ error: 'off' }, 503);
    await d.prepare(`INSERT INTO scores (board, id, name, score, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(board, id) DO UPDATE SET name = excluded.name, score = excluded.score, at = excluded.at WHERE excluded.score ${quick(board) ? '<' : '>'} scores.score`).bind(board, id, name, score, Date.now()).run(); return json({ ok: true });
  } catch { return json({ error: 'db' }, 500); }
};
