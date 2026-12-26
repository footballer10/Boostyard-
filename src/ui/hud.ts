import type { GameApi, HudApi, HudEvent, HudState, MatchRequest, PlayerSlot } from '../game/api';
import type { CarStats, Goal } from '../game/match';
import { LEVEL_NAMES, STYLE_NAMES } from '../bots/types';
import { clockText, TRIAL_MEDALS, trialRank } from '../training/trials';
import { ACTION_NAMES, hintFor } from '../input/keys';
import type { Action } from '../input/keys';
import { h, inkOn, put } from './dom';
import { icon, svg } from './icons';
import { rankBadge } from './rankbadge';

// Writes to the page only when something changed.
class Txt { private v: string | undefined; constructor(readonly el: HTMLElement) {} set(v: string) { if (v !== this.v) { this.v = v; this.el.textContent = v; } } }
class Cls { private v: boolean | undefined; constructor(readonly el: Element, private c: string) {} set(v: boolean) { if (v !== this.v) { this.v = v; this.el.classList.toggle(this.c, v); } } }
class Move { private x = -1e9; private y = -1e9; private s = -1; constructor(readonly el: HTMLElement) {} set(x: number, y: number, extra = '', s = 1) { if (Math.abs(x - this.x) < 0.25 && Math.abs(y - this.y) < 0.25 && Math.abs(s - this.s) < 0.01) return; this.x = x; this.y = y; this.s = s; this.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) ${extra}${s === 1 ? '' : ` scale(${s.toFixed(3)})`}`; } }

const ARC = 2 * Math.PI * 82 * 0.75;       // length of the three-quarter ring
const TAGS: Record<string, string> = { aerial: 'Aerial', long: 'Long shot', longShot: 'Long shot', wall: 'Off the wall', flipReset: 'Flip reset', reset: 'Flip reset', bank: 'Bank shot', doubleTap: 'Double tap', overtime: 'Overtime winner', dribble: 'Dribble', backwards: 'Backwards', ceiling: 'Ceiling shot', rebound: 'Rebound', flick: 'Flick', solo: 'Solo run', buzzer: 'At the buzzer', team: 'Team goal', fast: 'Rocket', open: 'Open goal' };
export const tagName = (t: string) => TAGS[t] || t.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
export const kmh = (uu: number) => Math.round(uu * 0.036);
// What each mode counts, for the score table and the results.
export const COLUMNS: Record<string, [string, (s: CarStats) => string | number][]> = {
  goals: [['Points', (s) => s.score], ['Goals', (s) => s.goals], ['Assists', (s) => s.assists], ['Saves', (s) => s.saves], ['Shots', (s) => s.shots], ['Wrecks', (s) => s.demos]],
  derby: [['Points', (s) => s.pts], ['Wrecks', (s) => s.demos], ['Hard hits', (s) => s.hard], ['Wanted', (s) => s.wanted], ['Wrecked', (s) => s.demoed]],
  king: [['Points', (s) => s.pts], ['Steals', (s) => s.steals], ['On roof', (s) => `${Math.round(s.carry)} s`], ['Touches', (s) => s.touches], ['Wrecks', (s) => s.demos]],
};
const INTRO_CALLS = ['call1', 'call2', 'call3', 'call4'] as const;

interface Tag { el: HTMLElement; m: Move; on: Cls; gold: Cls; name: Txt; fill: HTMLElement | null; b: number; o: number; ghost: Cls }

export class Hud implements HudApi {
  private w = 1; private hgt = 1; private req: MatchRequest | null = null; private shown = false; private me = -1; private tags: Tag[] = [];
  private el: Record<string, HTMLElement> = {}; private t!: Record<string, Txt>; private c!: Record<string, Cls>; private clock: { el: HTMLElement; v: string }[] = [];
  private arc!: SVGElement; private boostShown = -1; private speedShown = -1; private spd!: HTMLElement; private arrow!: Move; private bmark!: Move; private bmarkO = -1; private skip!: HTMLElement; private itemBar!: HTMLElement; private itemKey = ''; private itemMax = 0; private replaying = false; private ended = false; private skipV = -1;
  private objKey = ''; private scoresOn = false; private scoresAt = 0; private phase = ''; private hintKey = ''; private lastFps = 0;
  private timers = new Set<number>(); private bannerT = 0; private callsSeen = 0;

  constructor(private root: HTMLElement, private game: GameApi) { this.build(); root.hidden = true; addEventListener('resize', () => this.resize()); }

  private build() {
    const e = this.el, mk = (k: string, el: HTMLElement) => (e[k] = el);
    const digits = h('div.sb-clock');
    this.clock = Array.from({ length: 6 }, () => { const s = h('span'); digits.append(s); s.className = 'z'; return { el: s, v: ' ' }; });
    mk('board', h('div.sb', null,
      h('div.sb-t.t0', null, mk('n0', h('span.sb-n')), mk('s0', h('span.sb-s'))), mk('mid', h('div.sb-m', null, digits, mk('sub', h('div.sb-sub')))), h('div.sb-t.t1', null, mk('s1', h('span.sb-s')), mk('n1', h('span.sb-n')))));
    const ring = svg('0 0 200 200', `<g transform="rotate(135 100 100)" fill="none"><circle class="g-back" cx="100" cy="100" r="82" stroke-dasharray="${ARC} 999"/><circle class="g-fill" cx="100" cy="100" r="82" stroke-dasharray="0 999"/><circle class="g-tick" cx="100" cy="100" r="82" stroke-dasharray="1.6 ${(ARC / 12 - 1.6).toFixed(3)}" stroke-dashoffset="0.8"/></g>`, 'g-ring');
    this.arc = ring.querySelector('.g-fill') as SVGElement;
    this.spd = h('i');
    mk('gauge', h('div.gauge', null, h('div.g-disc'), ring, mk('boost', h('b.g-num')), h('span.g-inf', null, icon('loop')), mk('g-l', h('span.g-lab', null, 'BOOST')), h('div.g-spd', null, h('span.g-bar', null, this.spd), mk('speed', h('span')))));
    mk('flip', h('div.pill.flip', null, icon('flip'), h('span', null, 'Flip ready')));
    mk('cam', h('div.pill.cam', null, icon('ball'), mk('camt', h('span')), mk('camk', h('kbd'))));
    mk('item', h('div.pill.item', { hidden: true }, icon('bolt'), h('div', null, mk('itemt', h('b')), h('span.it-b', null, (this.itemBar = h('i')))), mk('itemk', h('kbd'))));
    mk('tags', h('div.tags'));
    mk('arrow', h('div.arrow', null, svg('0 0 60 60', '<path d="M30 2 52 30H8z" fill="var(--chalk)"/><circle cx="30" cy="40" r="15" fill="var(--ink-9)"/><circle cx="30" cy="40" r="12" fill="var(--chalk)"/><path d="m30 34 5.500 4-2 6.500h-7l-2-6.500z" fill="var(--ink-9)"/>'), mk('arrowd', h('span'))));
    // a small pointer over a far ball, so it never drowns in the crowd behind it
    mk('bmark', h('div.bmark', null, svg('0 0 24 16', '<path d="M3 2h18l-9 11z" fill="var(--chalk)" stroke="var(--ink-9)" stroke-width="2.500" stroke-linejoin="round"/>')));
    this.arrow = new Move(e.arrow); this.bmark = new Move(e.bmark);
    mk('count', h('div.count')); mk('awards', h('div.awards')); mk('feed', h('div.feed')); mk('calls', h('div.calls')); mk('banner', h('div.ban')); mk('goal', h('div.goalb'));
    mk('objs', h('div.objs')); mk('wheel', h('div.wheel')); mk('intro', h('div.intro')); mk('scores', h('div.scores')); mk('hint', h('div.thint')); mk('drill', h('div.drill')); mk('perf', h('div.perf')); mk('trial', h('div.trl')); mk('mode', h('div.pm'));
    this.skip = h('i'); mk('skipk', h('span.rp-t'));
    mk('replay', h('div.replay', null, h('div.rp-tl', null, h('b', null, 'REPLAY'), mk('rpwho', h('span'))), h('div.rp-br', null, h('span', null, 'Hold'), mk('skipk', h('kbd', null, 'Space')), h('span', null, 'to skip'), h('span.rp-bar', null, this.skip)), h('div.rp-c.a'), h('div.rp-c.b'), h('div.rp-c.c'), h('div.rp-c.d')));
    e.mode.hidden = e.objs.hidden = e.trial.hidden = e.drill.hidden = e.hint.hidden = e.scores.hidden = e.intro.hidden = e.replay.hidden = true;
    this.root.append(e.tags, e.arrow, e.bmark, e.replay, e.board, e.mode, e.gauge, h('div.pills', null, e.item, e.flip, e.cam), e.awards, e.feed, e.calls, e.objs, e.drill, e.trial, e.wheel, e.hint, e.count, e.banner, e.goal, e.intro, e.scores, e.perf);
    const T = (k: string) => new Txt(e[k]); this.t = { s0: T('s0'), s1: T('s1'), sub: T('sub'), boost: T('boost'), speed: T('speed'), camt: T('camt'), camk: T('camk'), itemt: T('itemt'), itemk: T('itemk'), arrowd: T('arrowd'), perf: T('perf'), lab: T('g-l') };
    const r = this.root; this.c = {
      ten: new Cls(e.mid, 'ten'), ot: new Cls(e.mid, 'ot'), low: new Cls(e.gauge, 'low'), empty: new Cls(e.gauge, 'none'), full: new Cls(e.gauge, 'full'), burn: new Cls(e.gauge, 'burn'), inf: new Cls(e.gauge, 'inf'), sonic: new Cls(e.gauge, 'sonic'), flip: new Cls(e.flip, 'on'), cam: new Cls(e.cam, 'on'), arrow: new Cls(e.arrow, 'on'),
      rep: new Cls(r, 'in-replay'), over: new Cls(r, 'is-over'), intro: new Cls(r, 'in-intro'), watch: new Cls(r, 'watching'), free: new Cls(r, 'no-clock'),
    };
  }
  private later(ms: number, f: () => void) { const t = window.setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); return t; }

  settings() {
    put(this.el.skipk, hintFor('jump', this.game.settings.input.keys));
    const s = this.game.settings; this.t.camk.set(hintFor('ballCam', s.input.keys)); this.t.itemk.set(hintFor('item', s.input.keys));
    this.calls();
    this.hintKey = ''; this.root.classList.toggle('no-names', !s.hud.names); this.resize();
  }
  resize() { this.w = this.root.clientWidth || innerWidth; this.hgt = this.root.clientHeight || innerHeight; }
  show(on: boolean) {
    this.shown = on; this.root.hidden = !on;
    for (const t of this.timers) clearTimeout(t); this.timers.clear();
    const e = this.el; for (const k of ['count', 'awards', 'feed', 'calls', 'banner', 'goal', 'intro', 'scores', 'tags']) e[k].replaceChildren();
    e.intro.hidden = e.replay.hidden = e.scores.hidden = e.mode.hidden = true; this.modeKey = ''; e.goal.className = 'goalb'; this.tags = []; this.objKey = ''; this.scoresOn = false; this.phase = ''; this.replaying = this.ended = false; this.callsSeen = 0;
    if (on) { this.resize(); this.settings(); } else this.req = null;
  }
  private teams(r: MatchRequest) {
    const s = this.root.style, cb = this.game.settings.graphics.colorblind, c = cb ? ['#1f5cff', '#ffc21f'] : r.teamColors || ['#2a8cff', '#ff7a1a'], n = r.teamNames || ['Blue', cb ? 'Yellow' : 'Orange'];
    s.setProperty('--t0', c[0]); s.setProperty('--t1', c[1]); s.setProperty('--t0-ink', inkOn(c[0])); s.setProperty('--t1-ink', inkOn(c[1]));
    this.el.n0.textContent = n[0]; this.el.n1.textContent = n[1];
  }
  private buildTags(s: HudState) {
    this.me = s.me; const mine = s.me >= 0 ? s.cars[s.me].team : -1;
    this.tags = s.cars.map((c, i) => {
      const mate = c.team === mine && i !== s.me, fill = mate || mine < 0 ? h('i') : null, n = h('b', null, c.name);
      const el = h(`div.tag.t${c.team}`, { class: mate ? 'mate' : '' }, n, fill && h('span.tag-b', null, fill)); this.el.tags.append(el);
      return { el, m: new Move(el), on: new Cls(el, 'on'), gold: new Cls(el, 'gold'), name: new Txt(n), fill, b: -1, o: -1, ghost: new Cls(el, 'dead') };
    });
  }

  update(s: HudState & { stats?: CarStats[] }) {
    if (!this.shown) return;
    const { t, c } = this, watching = s.me < 0;
    if (this.tags.length !== s.cars.length) { this.el.tags.replaceChildren(); this.buildTags(s); }
    if (s.phase !== this.phase) { this.phase = s.phase; if (s.phase === 'countdown' || s.phase === 'play') this.replaying = this.ended = false; if (s.phase !== 'intro') this.endIntro(); if (s.phase === 'countdown') { this.el.goal.className = 'goalb'; } }
    const rep = this.replaying || s.phase === 'replay', over = this.ended || s.phase === 'over'; c.rep.set(rep); c.over.set(over); c.intro.set(s.phase === 'intro'); c.watch.set(watching); c.free.set(!s.timed && s.phase !== 'intro' && (s.phase === 'free' || s.phase === 'drill'));
    // scoreboard
    t.s0.set(String(s.score[0])); t.s1.set(String(s.score[1]));
    const ck = s.clock.padStart(6, ' ').slice(-6); for (let i = 0; i < 6; i++) { const d = this.clock[i], v = ck[i]; if (d.v !== v) { d.v = v; d.el.textContent = v; d.el.className = v === ':' || v === '.' ? 'c' : v === ' ' ? 'z' : ''; } }
    c.ten.set(s.lastTen && !s.overtime); c.ot.set(s.overtime); t.sub.set(s.overtime ? 'OVERTIME' : this.req?.title || '');
    // boost
    if (!watching) {
      const b = Math.round(s.boost); if (b !== this.boostShown) { this.boostShown = b; this.arc.setAttribute('stroke-dasharray', `${((b / 100) * ARC).toFixed(1)} 999`); t.boost.set(String(b)); }
      c.low.set(b <= 20 && !s.unlimited); c.empty.set(b === 0 && !s.unlimited); c.full.set(b === 100); c.burn.set(s.boosting && (b > 0 || s.unlimited)); c.inf.set(s.unlimited); c.sonic.set(s.supersonic); t.lab.set(s.supersonic ? 'TOP SPEED' : 'BOOST');
      const k = Math.min(1, s.speed / 2300), q = Math.round(k * 60); if (q !== this.speedShown) { this.speedShown = q; this.spd.style.transform = `scaleX(${(q / 60).toFixed(3)})`; t.speed.set(`${kmh((q / 60) * 2300)} km/h`); }
      c.flip.set(s.inAir && s.canFlip); c.cam.set(s.ballCam); t.camt.set(s.ballCam ? (s.mode?.id === 'derby' ? 'Target cam' : 'Ball cam') : 'Car cam');
    }
    const it = s.item, ik = it ? `${it.id}|${it.ready}|${Math.round(it.wait * 10)}|${Math.round(it.active * 10)}` : '';
    if (ik !== this.itemKey) { this.itemKey = ik; const el = this.el.item; el.hidden = !it || watching; if (it) { t.itemt.set(it.active > 0 ? `${it.name} on` : it.id ? it.name : 'Next power-up'); el.classList.toggle('on', it.ready || it.active > 0); if (it.active > this.itemMax) this.itemMax = it.active; if (it.active <= 0) this.itemMax = 0; this.itemBar.style.transform = `scaleX(${(it.active > 0 ? it.active / this.itemMax : it.ready ? 1 : Math.max(0, 1 - it.wait / 9)).toFixed(2)})`; } }
    // name tags and the way to the ball
    const live = s.phase !== 'intro' && !rep && !over, bx = s.ball.sx, by = s.ball.sy, team = watching ? -1 : s.cars[s.me].team;
    for (let i = 0; i < s.cars.length; i++) {
      const k = s.cars[i], g = this.tags[i], mate = team < 0 || k.team === team;
      // never in front of the ball: the tag sits above its point, so the box to keep clear reaches upwards
      const dx = Math.abs(k.sx - (bx ?? -9)), dy = k.sy - (by ?? -9), clash = s.ball.onScreen && dx < 0.055 && dy > -0.03 && dy < 0.075;
      const gold = !!s.mode && s.mode.car === i; g.gold.set(gold);
      const reach = mate || gold ? 9000 : 3500, on = live && k.onScreen && !k.demoed && i !== s.me && !clash && k.dist < reach; g.on.set(on); if (!on) continue;
      g.name.set(k.name); g.m.set(k.sx * this.w, k.sy * this.hgt, '', Math.max(0.72, Math.min(1.05, 1.1 - k.dist / 11000)));
      const o = Math.round(Math.min(1, Math.max(gold ? 0.9 : mate ? 0.55 : 0, (reach - k.dist) / (reach * 0.35))) * 10) / 10; if (o !== g.o) { g.o = o; g.el.style.opacity = String(o); }
      if (g.fill) { const b = Math.round(k.boost / 4) / 25; if (b !== g.b) { g.b = b; g.fill.style.transform = `scaleX(${b})`; } }
    }
    const far = live && !s.ball.onScreen && s.phase !== 'goal' && this.game.settings.hud.ballArrow; c.arrow.set(far);
    if (far) {
      const a = s.ball.angle, sx = Math.sin(a), sy = -Math.cos(a), k = Math.min((this.w * 0.34) / Math.max(1e-3, Math.abs(sx)), (this.hgt * 0.27) / Math.max(1e-3, Math.abs(sy)));
      const x = this.w / 2 + sx * k, y = this.hgt * 0.42 + sy * k; this.arrow.set(x, y); (this.el.arrow.firstChild as SVGElement).style.transform = `rotate(${a.toFixed(2)}rad)`; t.arrowd.set(`${Math.round(s.ball.dist / 100)} m`);
    }
    const mk = live && s.ball.onScreen && s.phase !== 'goal' && this.game.settings.hud.ballArrow ? Math.round(Math.min(1, Math.max(0, (s.ball.dist - 2300) / 900)) * 10) / 10 : 0;
    if (mk !== this.bmarkO) { this.bmarkO = mk; this.el.bmark.style.opacity = String(mk); } if (mk) this.bmark.set(bx * this.w, by * this.hgt - Math.max(6, (this.hgt * 95) / s.ball.dist) - 3);
    // the rest changes rarely
    if (s.objectives.length || this.objKey) { let key = ''; for (const o of s.objectives) key += o.text + o.done + o.failed + o.progress; if (key !== this.objKey) { this.objKey = key; this.drawObjs(s); } }
    if (s.hint !== this.hintKey) { this.hintKey = s.hint; this.el.hint.hidden = !s.hint; if (s.hint) put(this.el.hint, this.keys(s.hint)); }
    if (s.mode) this.drawMode(s);
    if (s.trial || !this.el.trial.hidden) this.drawTrial(s.trial);
    if (s.drill || !this.el.drill.hidden) this.drawDrill(s.drill);
    const want = s.showScores && live; if (want !== this.scoresOn) { this.scoresOn = want; this.el.scores.hidden = !want; this.scoresAt = 0; }
    const now = performance.now(); if (want && now - this.scoresAt > 500) { this.scoresAt = now; this.drawScores(s); }
    if (now - this.lastFps > 500) { this.lastFps = now; const f = this.game.settings.graphics.showFps; t.perf.set(`${f ? `${Math.round(s.fps)} fps` : ''}${f && s.ping ? '   ' : ''}${s.ping ? `${Math.round(s.ping)} ms` : ''}`); }
    if (s.phase === 'replay') { const k = Math.round(s.skipHold * 50) / 50; if (k !== this.skipV) { this.skipV = k; this.skip.style.transform = `scaleX(${k})`; } }
  }
  // Text like "Press {jump} then {boost}" shows the player's own keys.
  keys(text: string): Node[] {
    return text.split(/(\{\w+\})/).filter(Boolean).map((p) => { const m = /^\{(\w+)\}$/.exec(p), k = m && this.game.settings.input.keys[m[1] as Action]; return k ? h('kbd', null, hintFor(m![1] as Action, this.game.settings.input.keys)) : document.createTextNode(p); });
  }
  private drawObjs(s: HudState) {
    this.el.objs.hidden = !s.objectives.length;
    put(this.el.objs, h('small', null, 'Match goals'), s.objectives.map((o) => h('div.obj', { class: o.done ? 'done' : o.failed ? 'failed' : '' }, h('span.box', null, (o.done || o.failed) && icon(o.done ? 'check' : 'cross')), h('span', null, o.text), o.progress && !o.done && !o.failed && h('b', null, o.progress))));
  }
  // Time trials: a big clock, the ring count and how far ahead or behind the ghost you are.
  private trialKey = ''; private trialMs = h('b.num'); private trialAt = 0;
  private drawTrial(d: HudState['trial']) {
    const el = this.el.trial; el.hidden = !d; this.root.classList.toggle('in-trial', !!d); if (!d) { this.trialKey = ''; return; }
    const now = performance.now(); if (now - this.trialAt > 30 || d.state !== 'go') { this.trialAt = now; this.trialMs.textContent = clockText(d.ms).slice(0, d.state === 'end' ? 9 : 7); }
    const key = `${d.ring}|${d.delta}|${d.best}|${d.medal}|${d.state}`; if (key === this.trialKey) return; this.trialKey = key;
    const i = d.targets.findIndex((_, k) => k >= trialRank(d.targets, d.best)), next = i < 0 ? '' : `${TRIAL_MEDALS[i]} ${clockText(d.targets[i])}`;
    put(el, h('small', null, d.name), h('div.trl-t', { class: d.state }, this.trialMs, d.delta && h('em', { class: d.ahead ? 'up' : 'down' }, d.delta)), h('div.trl-p', null, Array.from({ length: d.rings }, (_, k) => h('i', { class: k < d.ring ? 'on' : k === d.ring ? 'now' : '' }))), h('p', null, h('span', null, d.best ? `Best ${clockText(d.best)}` : 'No time yet'), next && h('span', null, next), h('span', null, h('kbd', null, hintFor('reset', this.game.settings.input.keys)), 'Again')));
  }
  // Under the scoreboard: who is wanted, who has the ball and how far both teams are, or how long the rally is.
  private modeKey = '';
  private drawMode(s: HudState) {
    const m = s.mode!, el = this.el.mode, c = s.cars[m.car], show = (s.phase === 'play' || s.phase === 'countdown') && !s.showScores; if (el.hidden === show) el.hidden = !show; if (!show) return;
    const key = `${m.car}|${m.roof}|${m.id === 'king' ? s.score.join() : ''}|${m.rally}|${m.team}`; if (key === this.modeKey) return; this.modeKey = key;
    const who = c && (c.me ? 'You' : c.name), bar = (t: 0 | 1) => h(`div.pm-b.t${t}`, null, h('i', { style: { transform: `scaleX(${Math.min(1, s.score[t] / m.target).toFixed(3)})` } }));
    if (m.id === 'king') put(el, bar(0), h('div.pm-c', { class: c ? `t${c.team}` : '' }, icon('crown'), h('b', null, !c ? 'Loose ball' : c.me ? 'You have it' : `${who} has it`), h('small', null, m.roof ? 'On the roof: 2 a second' : c ? '1 a second' : `First to ${m.target}`)), bar(1));
    else if (m.id === 'derby') put(el, h('div.pm-c', { class: c ? `t${c.team}` : '' }, icon('crown'), h('b', null, !c ? 'Nobody is wanted yet' : c.me ? 'You are wanted' : `Wanted: ${who}`), h('small', null, c ? 'Hits count double' : 'Wreck 3, hard hit 1')));
    else put(el, h('div.pm-c', { class: m.team >= 0 ? `t${m.team}` : '' }, icon('ball'), h('b', null, m.team < 0 ? 'First touch decides' : m.rally ? `${m.rally} ${m.rally === 1 ? 'return' : 'returns'}` : s.me >= 0 && s.cars[s.me].team === m.team ? 'Flying for you' : s.me < 0 ? 'On its way' : 'Incoming'), h('span.pm-p', null, Array.from({ length: 10 }, (_, k) => h('i', { class: k < m.rally ? 'on' : '' })))));
  }
  private drillKey = '';
  private drawDrill(d: HudState['drill']) {
    this.el.drill.hidden = !d; if (!d) { this.drillKey = ''; return; }
    const key = `${d.name}|${d.time.toFixed(1)}|${d.attempt}|${d.score}`; if (key === this.drillKey) return; this.drillKey = key;
    put(this.el.drill, h('h4', null, d.name), h('div.dr', null, d.attempts > 0 && h('span', null, h('small', null, 'Try'), h('b', null, `${d.attempt}/${d.attempts}`)), h('span', null, h('small', null, 'Score'), h('b', null, d.score)), d.time > 0 && h('span', null, h('small', null, 'Time'), h('b', null, d.time.toFixed(1)))), d.targets && h('p', null, d.targets));
  }
  private drawScores(s: HudState & { stats?: CarStats[] }) {
    const cols = (COLUMNS[s.mode?.id || ''] || COLUMNS.goals).slice(0, 5);
    const table = (team: 0 | 1) => h(`div.sc-t.t${team}`, null, h('div.sc-h', null, h('b', null, this.req?.teamNames?.[team] || (team ? this.el.n1.textContent : 'Blue')), h('b.num', null, s.score[team])),
      s.cars.map((c, i) => ({ c, st: s.stats?.[i] })).filter((x) => x.c.team === team).map(({ c, st }) => h('div.sc-r', { class: c.me ? 'me' : '' }, h('span', null, c.name, c.demoed && h('em', null, ' out')), st ? cols.map(([, f]) => h('i', null, f(st))) : [null], c.ping ? h('small', null, `${Math.round(c.ping)} ms`) : null)));
    put(this.el.scores, h('div.sc-c', null, h('span'), s.stats && cols.map(([x]) => h('i', null, x))), table(0), table(1));
  }

  event(e: HudEvent) {
    switch (e.type) {
      case 'intro': this.req = e.request; this.el.wheel.classList.remove('on'); this.teams(e.request); this.calls(); this.intro(e.request); break;
      case 'count': this.endIntro(); this.count(e.n); break;
      case 'goal': this.goal(e.goal, e.scorer, e.assist, e.mine); break;
      case 'award': this.award(e.text, e.points); break;
      case 'feed': this.feed(e.text, e.team); break;
      case 'call': this.call(e.from, e.team, e.text); break;
      case 'banner': this.banner(e.text, e.sub || '', e.tone); break;
      case 'replay': this.replaying = e.on; this.el.replay.hidden = !e.on; this.bmarkO = -1; this.el.bmark.style.opacity = '0'; if (e.on) { this.el.goal.className = 'goalb'; put(this.el.rpwho, `${e.scorer || ''}${e.goal?.own ? ' (own goal)' : ''}`, e.goal ? h('em', null, `${kmh(e.goal.speed)} km/h`) : null); } break;
      case 'final': this.banner('Time is up', 'Play goes on until the ball lands', 'info'); break;
      case 'overtime': this.banner(this.req?.mode === 'derby' ? 'Sudden death' : 'Overtime', this.req?.mode === 'derby' ? 'Next hit wins' : this.req?.mode === 'king' ? 'Next point wins' : 'Next goal wins', 'epic'); break;
      case 'over': this.ended = true; this.over(e.outcome.winner, e.outcome.myTeam, e.outcome.score, this.me < 0); break;
      case 'flipReady': this.award('Flip is back', 0); break;
    }
  }
  setRequest(r: MatchRequest) { this.req = r; this.teams(r); }
  private count(n: number) {
    const el = h('b', { class: n === 0 ? 'go' : '' }, n === 0 ? 'GO!' : n); this.el.count.replaceChildren(el); this.later(n === 0 ? 700 : 950, () => el.remove());
    if (n === 3) { this.el.goal.className = 'goalb'; this.el.banner.replaceChildren(); if (this.req?.kind === 'watch') this.el.wheel.classList.add('on'); else if (this.el.wheel.childElementCount && this.callsSeen++ < 2) { this.el.wheel.classList.add('on'); this.later(9000, () => this.el.wheel.classList.remove('on')); } }
  }
  private goal(g: Goal, scorer: string, assist: string, mine: boolean) {
    const el = this.el.goal; el.className = 'goalb'; void el.offsetWidth;
    put(el, h('div.gb-a', null, g.own ? 'OWN GOAL' : 'GOAL!'), h('div.gb-b', null, h('div.gb-n', null, h('b', null, scorer || 'Goal'), assist && h('span', null, `Set up by ${assist}`)), h('div.gb-s', null, h('b.num', null, kmh(g.speed)), h('small', null, 'km/h'))), g.tags.length > 0 && h('div.gb-t', null, g.tags.map((t) => h('span', null, tagName(t)))));
    el.className = `goalb on t${g.team}${mine ? ' mine' : ''}`; this.later(3600, () => el.classList.remove('on'));
  }
  private award(text: string, points: number) {
    const el = h('div.aw', { class: points >= 50 ? 'big' : '' }, h('span', null, text), points > 0 && h('b', null, `+${points}`)); this.el.awards.prepend(el);
    while (this.el.awards.children.length > 3) this.el.awards.lastChild!.remove(); this.later(2100, () => el.classList.add('out')); this.later(2400, () => el.remove());
  }
  private feed(text: string, team: number) { const el = h('div.fd', { class: team >= 0 ? `t${team}` : '' }, text); this.el.feed.append(el); while (this.el.feed.children.length > 4) this.el.feed.firstChild!.remove(); this.later(4600, () => el.classList.add('out')); this.later(4900, () => el.remove()); }
  private call(from: string, team: number, text: string) { const el = h(`div.cl.t${team}`, null, h('b', null, from), h('span', null, text)); this.el.calls.append(el); while (this.el.calls.children.length > 4) this.el.calls.firstChild!.remove(); this.later(4200, () => el.classList.add('out')); this.later(4500, () => el.remove()); }
  private banner(text: string, sub: string, tone: string, ms = 2600) {
    const el = h('div.bn', { class: tone }, h('b', null, text), sub && h('span', null, sub)); this.el.banner.replaceChildren(el); clearTimeout(this.bannerT);
    this.bannerT = this.later(ms, () => { el.classList.add('out'); this.later(300, () => el.remove()); });
  }
  private over(winner: number, my: number, score: [number, number], watching: boolean) {
    const names = this.req?.teamNames || ['Blue', this.el.n1.textContent!]; this.el.goal.className = 'goalb';
    if (winner < 0) this.banner('Draw', `${score[0]} - ${score[1]}`, 'info', 6000);
    else if (watching) this.banner(`${names[winner]} win`, `${score[0]} - ${score[1]}`, 'epic', 6000);
    else this.banner(winner === my ? 'You win!' : 'You lose', `${names[0]} ${score[0]} - ${score[1]} ${names[1]}`, winner === my ? 'epic' : 'bad', 6000);
  }
  // Bottom left: quick calls when there is a team mate to hear them, or how to change cars when watching.
  private calls() {
    const k = this.game.settings.input.keys, me = this.req?.slots.find((s) => s.info.me), item = (a: Action, text: string) => h('span', null, h('kbd', null, hintFor(a, k)), text);
    if (this.req?.kind === 'watch') put(this.el.wheel, item('ballCam', 'Next car'), item('pause', 'Menu'));
    else if (me && !this.req!.slots.some((s) => s !== me && s.info.team === me.info.team)) this.el.wheel.replaceChildren();
    else put(this.el.wheel, INTRO_CALLS.map((a) => item(a, ACTION_NAMES[a].replace('Call: ', ''))));
  }
  private intro(r: MatchRequest) {
    if (r.kind === 'free' || r.kind === 'drill' || r.kind === 'tutorial' || r.kind === 'online') return;
    const card = (s: PlayerSlot, i: number) => {
      const g = s.taunts?.greeting, p = s.profile, line = s.info.me ? 'You' : p ? `${LEVEL_NAMES[Math.max(0, Math.min(9, Math.round(p.level) - 1))]} ${STYLE_NAMES[p.style].toLowerCase()}` : 'Friend';
      return h(`div.ic.t${s.info.team}`, { style: { animationDelay: `${i * 0.09 + 0.15}s` } }, s.info.rank !== undefined && rankBadge(s.info.rank, 'ic-r'), h('b', null, s.info.name), h('small', null, s.info.title && !p ? s.info.title : line), g?.length ? h('q', null, g[Math.floor(Math.random() * g.length)]) : null);
    };
    const side = (t: 0 | 1) => h(`div.is.t${t}`, null, h('h2', null, r.teamNames?.[t] || (t ? this.el.n1.textContent : 'Blue')), r.slots.filter((s) => s.info.team === t).map(card));
    put(this.el.intro, side(0), h('div.iv', null, r.title && h('span', null, r.title), h('b', null, 'VS')), side(1)); this.el.intro.hidden = false; this.el.intro.className = 'intro';
  }
  private endIntro() { const el = this.el.intro; if (el.hidden || el.classList.contains('out')) return; el.classList.add('out'); this.later(350, () => { el.hidden = true; el.replaceChildren(); }); }
}
