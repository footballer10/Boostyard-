// Shared replay clips. POST the packed clip (at most 260 KB) -> { id }. GET /api/clip?id=... -> the same bytes.
interface Env { DB?: any }
const MAX = 260_000, KEEP = 3000, ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
const say = (o: unknown, status: number) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
let ready = false;
async function db(env: Env) { if (!env.DB) return null; if (!ready) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS clips (id TEXT PRIMARY KEY, data BLOB NOT NULL, at INTEGER NOT NULL)').run(); ready = true; } return env.DB; }
export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  const id = new URL(request.url).searchParams.get('id') || ''; if (!/^[a-z0-9]{8}$/.test(id)) return say({ error: 'id' }, 400);
  try { const d = await db(env); if (!d) return say({ error: 'off' }, 503); const r = await d.prepare('SELECT data FROM clips WHERE id = ?').bind(id).first(); if (!r) return say({ error: 'gone' }, 404); return new Response(new Uint8Array(r.data), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } }); } catch { return say({ error: 'db' }, 500); }
};
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const a = new Uint8Array(await request.arrayBuffer()); if (a.length < 100 || a.length > MAX || a[0] !== 66 || a[1] !== 89 || a[2] !== 67) return say({ error: 'data' }, 400);
  try {
    const d = await db(env); if (!d) return say({ error: 'off' }, 503); const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => ALPHA[x % ALPHA.length]).join('');
    await d.prepare('INSERT INTO clips (id, data, at) VALUES (?, ?, ?)').bind(id, a.buffer, Date.now()).run();
    // the oldest ones make room
    await d.prepare('DELETE FROM clips WHERE id IN (SELECT id FROM clips ORDER BY at DESC LIMIT -1 OFFSET ?)').bind(KEEP).run(); return say({ id }, 200);
  } catch { return say({ error: 'db' }, 500); }
};
