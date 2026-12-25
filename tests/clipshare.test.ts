import { expect, it } from 'vitest';
import { Match } from '../src/game/match';
import { Recorder } from '../src/game/recorder';
import { packClip, unpackClip } from '../src/net/clipshare';
it('a shared clip is small and comes back the same', async () => {
  const look = { body: 'kicker', paint: 'team', accent: '', wheels: '', trail: 'classic', explosion: 'classic' }, cars = [0, 1, 2, 3, 4, 5].map((i) => ({ id: i, team: (i % 2) as 0 | 1, name: 'n' + i, look, bot: true, me: i === 0 }));
  const m = new Match({ arena: 'neon', mode: 'soccar', minutes: 5, seed: 2, cars }), r = new Recorder(6, m.world.pads.length); let s = 5; const q = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 1400; t++) { for (const c of m.world.cars) if (q() < 0.05) Object.assign(c.controls, { throttle: 1, steer: q() * 2 - 1, jump: q() < 0.3, boost: q() < 0.5, pitch: q() * 2 - 1 }); m.tick(); for (const e of m.world.events) r.event(e); m.world.events.length = 0; if (t % 2) r.add(m.world, m.time); }
  const c = r.clip(1, 9, { name: 'Test', arena: 'neon', mode: 'soccar', cars, ballRadius: 91.25 }), a = await packClip(c), b = await unpackClip(a); console.log('bytes', a.length);
  expect(a.length).toBeLessThan(200000); let worst = 0; for (let i = 0; i < b.data.length; i++) { const k = i % c.size; if (k >= 1 && k <= 3) worst = Math.max(worst, Math.abs(b.data[i] - c.data[i])); }
  expect(worst).toBeLessThan(8); expect(b.events.length).toBe(c.events.length); await expect(unpackClip(new Uint8Array([66, 89, 67, 1, 2, 3]))).rejects.toThrow();
});
