// Builds the car meshes: npx tsx src/render/cars/bake/bake.ts [ids...] [--fast]   -> src/render/cars/data/<id>.bin
import { writeFileSync, mkdirSync } from 'node:fs';
import { DESIGNS } from './designs/index.ts';
import { contour, cullAndLabel, simplify, finish, type Raw, type Final } from './mesh.ts';
import type { BodyMeta } from '../mats.ts';
const args = process.argv.slice(2), fast = args.includes('--fast'), ids = args.filter(a => !a.startsWith('--'));
const dir = new URL('../data/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
const HALF = [5000, 1900];                                     // triangles for half a car: high, low
const oct = (x: number, y: number, z: number) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z); let u = x / s, v = y / s; if (z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = b; } return [Math.round(u * 32767), Math.round(v * 32767)]; };
for (const id of ids.length ? ids : Object.keys(DESIGNS)) {
  const t0 = Date.now(), kit = DESIGNS[id](), parts = kit.finish(), raw: Raw = { pos: [], tri: [], lab: [], part: [] };
  parts.forEach((p, i) => { const n = raw.lab.length; contour(p, i, raw, fast ? 1.2 : 0.85); if (raw.lab.length === n) console.log(`  part ${i} (mat ${p.mat}) is empty`); });
  const t1 = Date.now(), m = cullAndLabel(raw, parts), t2 = Date.now(), wh = kit.wheels(), all = [wh, ...parts.map(p => p.d)];
  const occ = (x: number, y: number, f: number) => { let d = 99; for (const q of all) { const v = q(x, y, f); if (v < d) d = v; } return d; };
  const lods: Final[] = []; simplify(m, HALF, r => lods.push(finish(r, parts, occ)));
  const use = new Map<number, number>(); { /* triangles per slot, for tuning */ const f = lods[0]; for (let i = 0; i < f.idx.length; i += 3) { const k = f.mat[f.idx[i]]; use.set(k, (use.get(k) ?? 0) + 1); } }
  const meta: BodyMeta = { id, wheel: kit.wheel, nozzles: kit.nozzles, lods: lods.map(l => ({ nv: l.mat.length, nt: l.idx.length / 3 })) };
  const head = Buffer.from(JSON.stringify(meta).padEnd(Math.ceil((JSON.stringify(meta).length + 4) / 4) * 4 - 4 + 4, ' ')), bufs: Buffer[] = [];
  const hl = Buffer.alloc(4); hl.writeUInt32LE(head.length); bufs.push(hl, head);
  for (const l of lods) {
    const nv = l.mat.length, p = new Int16Array(nv * 4), n = new Int16Array(nv * 2), ix = new Uint16Array(Math.ceil(l.idx.length / 2) * 2);
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) p[i * 4 + k] = Math.round(l.pos[i * 3 + k] * 256);
      p[i * 4 + 3] = l.mat[i] | (l.proj[i] << 4) | (Math.round(l.ao[i] * 255) << 8);
      const o = oct(l.nor[i * 3], l.nor[i * 3 + 1], l.nor[i * 3 + 2]); n[i * 2] = o[0]; n[i * 2 + 1] = o[1];
    }
    for (let t = 0; t < l.idx.length; t += 3) {   // wind every triangle so that it faces along its normal
      const [a, b, c] = [l.idx[t], l.idx[t + 1], l.idx[t + 2]], P = l.pos, u = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), w = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]);
      const N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], s = [0, 1, 2].reduce((q, k) => q + N[k] * (l.nor[a * 3 + k] + l.nor[b * 3 + k] + l.nor[c * 3 + k]), 0);
      ix[t] = a; ix[t + 1] = s > 0 ? b : c; ix[t + 2] = s > 0 ? c : b;
    }
    bufs.push(Buffer.from(p.buffer), Buffer.from(n.buffer), Buffer.from(ix.buffer));
  }
  const out = Buffer.concat(bufs); writeFileSync(dir + id + '.bin', out);
  console.log(`${id}: raw ${raw.lab.length} culled ${m.lab.length} -> ${meta.lods.map(l => l.nt * 2 + ' tris ' + l.nv * 2 + ' verts').join(' | ')}; ${(out.length / 1024) | 0} KB; mesh ${t1 - t0} cull ${t2 - t1} rest ${Date.now() - t2} ms; slots ${[...use].map(e => e.join(':')).join(' ')}`);
}
