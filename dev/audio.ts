import { GameAudio } from '../src/audio/audio';
import { BANK } from '../src/audio/bank';
import type { CarInfo, CarPose, Frame } from '../src/game/types';
// Sound test page: buttons for every sound, and a pretend match with a car whose speed follows a script.
const a = new GameAudio(), box = document.getElementById('b')!;
const car = (y: number): CarPose => ({ x: 0, y, z: 17, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, boost: 50, steer: 0, sus: [0, 0, 0, 0], touch: [true, true, true, true], boosting: false, supersonic: false, sliding: false, ground: true, demoed: false });
const N = 6, info: CarInfo[] = Array.from({ length: N }, (_, i) => ({ id: i, team: (i % 2) as 0 | 1, name: 'c' + i, bot: i > 0, me: i === 0, look: { body: ['kicker', 'brawler', 'talon', 'lumen', 'comet', 'nimbus'][i], paint: '', accent: '', wheels: '', trail: '', explosion: '' } }));
const f: Frame = { t: 0, ball: { x: 0, y: 0, z: 93, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, visible: true }, cars: info.map((_, i) => car(i * 700)), pads: [] };
const sim = { on: false, speed: 0, boost: false, slide: false, others: true, scale: 1 };
let last = performance.now(); const tick = () => { const n = performance.now(), dt = (n - last) / 1000; last = n; if (sim.on) { const m = f.cars[0]; m.vy = sim.speed; m.boosting = sim.boost; m.supersonic = sim.speed > 2200; m.sliding = sim.slide; for (let i = 1; i < N; i++) { const c = f.cars[i]; c.vx = sim.others ? 1200 * Math.sin(n / 900 + i) : 0; c.x += c.vx * dt; c.boosting = sim.others && Math.sin(n / 1300 + i * 2) > 0.4; c.demoed = !sim.others; } a.update(f, dt, { x: 0, y: -300, z: 120, rx: 1, ry: 0, rz: 0 }, 0, sim.scale); } };
setInterval(tick, 16);
const add = (t: string, fn: () => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { a.unlock(); fn(); }; box.append(b); };
add('Start match', () => { a.startMatch(info, 'sunset'); sim.on = true; }); add('Stop', () => { sim.on = false; a.stopMatch(); }); add('Faster', () => (sim.speed = Math.min(2300, sim.speed + 400))); add('Slower', () => (sim.speed = Math.max(0, sim.speed - 400))); add('Boost', () => (sim.boost = !sim.boost)); add('Slide', () => (sim.slide = !sim.slide)); add('Slow motion', () => (sim.scale = sim.scale < 1 ? 1 : 0.3));
for (const s of [200, 700, 1500, 2400, 3500]) add('Hit ' + s, () => a.event({ type: 'touch', car: 0, speed: s, x: 0, y: 0, z: 90, nx: 0, ny: 1, nz: 0 }, 0));
for (const x of ['classic', 'confetti', 'fireworks', 'crystal', 'neon', 'lava', 'tornado']) add('Goal ' + x, () => a.goal(0, true, x));
for (const m of ['menu', 'garage', 'career', 'match', 'replay', 'victory', null] as const) add('Music ' + m, () => a.music(m));
for (const id of Object.keys(BANK)) add(id, () => (a as unknown as { shot(i: string, o: object): void }).shot(id, { gain: 0.6, bus: 'ui' }));
Object.assign(window, { a, sim, f, info });
