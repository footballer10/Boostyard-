// Lets a top bot try every shooting, saving, touch and clear drill, to find drills that cannot be won.
import { Bot } from '../src/bots/bot';
import { Match } from '../src/game/match';
import { DRILLS } from '../src/training/catalog';
import { DrillScript } from '../src/training/runner';
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' }, out: string[] = [];
for (const d of DRILLS) {
  if (!['score', 'save', 'touch', 'clear', 'centre'].includes(d.goal.kind)) continue;
  const m = new Match({ arena: 'neon', mode: 'soccar', minutes: 0, freeplay: true, seed: 2, cars: [{ id: 0, team: 0, name: 'a', look, bot: true, me: true }] }), s = new DrillScript(d), b = new Bot(0, { level: 10, style: 'balanced', seed: 1 });
  s.start(m); let a = 0;
  for (let t = 0; t < 120 * 150 && !s.done; t++) { if (s.hud!.attempt !== a) { a = s.hud!.attempt; b.reset(); } Object.assign(m.world.cars[0].controls, b.think(m.world)); m.tick(); s.tick(m); for (const e of m.world.events) s.event(e, m); m.world.events.length = 0; m.out.length = 0; }
  out.push(`${d.id} ${s.result?.score ?? '?'}/${d.attempts}${(s.result?.medal ?? 0) ? '' : ' !'}`);
}
console.log(out.join('  |  '));
