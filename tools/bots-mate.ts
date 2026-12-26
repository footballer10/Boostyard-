// How good a teammate is a bot for a person? A stand-in for an average player (level 3 to 5, chases the ball, tells nobody what it is up to, calls "I got it" now and then)
// plays with one or two bots against a bot team. Old and new teammates play the same matches; the stand-in and the opponents come from the old copy both times.
//   OLD=/path/to/old/src/bots HUM=/path/to/second/copy/src/bots npx tsx tools/bots-mate.ts MATCHES "7:5,9:6" 2 [new|old|both]      teammate level : opponent level, team size
// Prints for five minutes of play: double commits, goals against with nobody back, bumps between teammates, and so on.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { World } from '../src/sim/world';
import { Bot as New } from '../src/bots/bot';
import { T } from '../src/bots/tune';
if (process.env.TUNE) Object.assign(T, JSON.parse(process.env.TUNE));

interface Job { which: string; mate: number; foe: number; size: number; seed: number; minutes: number }
interface Out { win: number; gf: number; ga: number; double: number; open: number; bump: number; knock: number; calls: number; stolen: number; pass: number; hum: number; bot: number; humGoals: number; idle: number; far: number }
const KEYS: (keyof Out)[] = ['win', 'gf', 'ga', 'double', 'open', 'bump', 'knock', 'calls', 'stolen', 'pass', 'hum', 'bot', 'humGoals', 'idle', 'far'];
export async function play(j: Job): Promise<Out> {
  const Old = (await import((process.env.OLD ?? '../src/bots') + '/bot.ts')).Bot as typeof New, Hum = (await import((process.env.HUM ?? process.env.OLD ?? '../src/bots') + '/bot.ts')).Bot as typeof New, Mate = j.which === 'new' ? New : Old;
  const w = new World(); w.seed(j.seed * 7919 + 13); const us = (j.seed % 2) as 0 | 1, bots: New[] = [], o: Out = { win: 0, gf: 0, ga: 0, double: 0, open: 0, bump: 0, knock: 0, calls: 0, stolen: 0, pass: 0, hum: 0, bot: 0, humGoals: 0, idle: 0, far: 0 };
  for (let t = 0; t < 2; t++) for (let i = 0; i < j.size; i++) {
    const c = w.addCar(t as 0 | 1), seed = j.seed * 31 + i * 17 + t;
    bots.push(t !== us ? new Old(c.id, { level: j.foe, style: 'balanced', seed }) : i === 0 ? new Hum(c.id, { level: 3 + (j.seed % 3), style: 'chaser', seed }) : new Mate(c.id, { level: j.mate, style: 'balanced', seed }));
  }
  const h = us * j.size, me = w.cars[h], f = us ? -1 : 1, ours = w.cars.filter((c) => c.team === us), mates = ours.filter((c) => c !== me), human = bots[h];
  bots.forEach((b) => { if (b !== human) b.humans = [me.id]; });
  w.kickoff(); bots.forEach((b) => b.reset());
  let wait = 0, dbl = -999, called = -1, last = { car: -1, tick: 0 }, nextCall = 0, had = false; const back: boolean[] = []; let r = j.seed * 48271 % 2147483647; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < j.minutes * 7200; n++) {
    bots.forEach((b, i) => Object.assign(w.cars[i].controls, b.think(w)));
    const shot = human.hasShot; if (shot && !had && n > nextCall && !w.ballGone) { nextCall = n + 700; if (rnd() < 0.3) { o.calls++; called = n; bots.forEach((b, i) => { if (b !== human && w.cars[i].team === us) b.call('mine', me.id); }); } } had = shot;
    w.step(); const b = w.ball;
    // both on their way to the ball and close to it
    const near = (c: typeof me) => { const x = b.px - c.px, y = b.py - c.py, L = Math.hypot(x, y); return !c.demoed && L < 1100 && (c.vx * x + c.vy * y) / (L || 1) > 450; };
    if (!w.ballGone && n > dbl + 180 && near(me) && mates.some(near)) { o.double++; dbl = n; }
    if (n % 12 === 0) { back.push(ours.some((c) => !c.demoed && c.py * f < b.py * f - 100)); if (mates.some((c) => c.speed() < 100)) o.idle += 12 / 7200; if (Math.min(...mates.map((c) => Math.hypot(c.px - me.px, c.py - me.py))) > 5500) o.far += 12 / 7200; }
    for (const e of w.events) {
      if (e.type === 'touch') {
        const c = w.cars[e.car]; if (c === me) { o.hum++; if (last.car >= 0 && w.cars[last.car] !== me && w.cars[last.car].team === us && n - last.tick > 30 && n - last.tick < 480) o.pass++; called = -1; }
        else if (c.team === us) { o.bot++; if (called >= 0 && n - called < 300) { o.stolen++; called = -1; } } else called = -1;
        last = { car: e.car, tick: n };
      } else if (e.type === 'bump' || e.type === 'demo') { const A = w.cars[e.car], B = w.cars[e.other]; if (A.team === us && B.team === us) { o.bump++; if (B === me && Math.hypot(b.px - me.px, b.py - me.py) < 900) o.knock++; } }
      else if (e.type === 'goal') { wait = 60; if (e.team === us) { o.gf++; if (last.car >= 0 && w.cars[last.car] === me) o.humGoals++; } else { o.ga++; if (!back[Math.max(0, back.length - 16)]) o.open++; } }
    }
    w.events.length = 0; if (w.ballGone && --wait <= 0) { w.kickoff(); bots.forEach((q) => q.reset()); back.length = 0; called = -1; last.car = -1; }
  }
  o.win = o.gf > o.ga ? 1 : o.gf === o.ga ? 0.5 : 0; return o;
}
if (process.env.MATE_WORKER) process.on('message', async (j: Job) => { process.send!({ j, o: await play(j) }); });
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [n = '10', sets = '7:5', size = '2', which = 'both', minutes = '4'] = process.argv.slice(2), jobs: Job[] = [], sum = new Map<string, Record<string, number>>();
  for (const s of sets.split(',')) { const [mate, foe] = s.split(':').map(Number); for (const q of which === 'both' ? ['old', 'new'] : [which]) for (let i = 1; i <= +n; i++) jobs.push({ which: q, mate, foe, size: +size, seed: i + Number(process.env.SEED ?? 0), minutes: +minutes }); }
  let next = 0, left = jobs.length;
  for (let i = 0; i < Number(process.env.WORKERS ?? 3); i++) {
    const p = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, MATE_WORKER: '1' }, execArgv: process.execArgv }), feed = () => { if (next < jobs.length) p.send(jobs[next++]); else p.kill(); };
    p.on('message', ({ j, o }: { j: Job; o: Out }) => {
      const k = `${j.which} L${j.mate} v L${j.foe} ${j.size}v${j.size}`, s = sum.get(k) ?? {}; sum.set(k, s); for (const q of KEYS) s[q] = (s[q] ?? 0) + o[q]; feed();
      if (--left === 0) console.table(Object.fromEntries([...sum].sort((a, b) => a[0].slice(4) < b[0].slice(4) ? -1 : 1).map(([k2, v]) => [k2, Object.fromEntries(KEYS.map((q) => [q === 'win' ? 'win%' : q, +(v[q] / +n * (q === 'win' ? 100 : 5 / +minutes)).toFixed(2)]))])));
    });
    feed();
  }
}
