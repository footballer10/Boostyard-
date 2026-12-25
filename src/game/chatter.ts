import { PERSONAS, SHARED } from '../content/chatter';
import type { Moment } from '../content/chatter';
import type { PlayerSlot } from './api';
import type { Goal } from './match';
import type { Team } from './types';
// Decides who says what during a match: at most one line in about 12 seconds, and no line twice.
export const GAP = 12;
export interface Said { who: number; text: string }
const LATER: Partial<Record<Moment, number>> = { goal: 0.5, concede: 0.6, revenge: 0.5, streak: 0.5, rattled: 0.6, won: 1.6, lost: 1.6, kickoff: 0.2 };
export class Chatter {
  private used = new Set<string>(); private quietFor = 0; private next: (Said & { t: number }) | null = null; private row: [number, number] = [0, 0]; private lastGoal = [-99, -99]; private t = 0; private kicks = 0; private warned = false; private hitBy = new Map<number, number>();
  private talkers: number[];
  constructor(private slots: PlayerSlot[], private myTeam: Team, private rnd: () => number = Math.random) {
    const bots = slots.map((s, i) => i).filter((i) => slots[i].info.bot), named = (i: number) => !!slots[i].voice || slots[i].info.name in PERSONAS; this.talkers = bots.filter(named);
    for (const team of [0, 1] as Team[]) if (team !== myTeam && !this.talkers.some((i) => slots[i].info.team === team)) { const i = bots.find((k) => slots[k].info.team === team); if (i !== undefined) this.talkers.push(i); }
    for (const s of slots) for (const g of s.taunts?.greeting || []) this.used.add(g);      // already on the intro card
  }
  reset() { this.next = null; this.row = [0, 0]; this.lastGoal = [-99, -99]; this.kicks = 0; this.warned = false; this.hitBy.clear(); }
  // Call every drawn frame; hands over a line when its time has come.
  tick(dt: number): Said | null { this.t += dt; this.quietFor -= dt; const n = this.next; if (!n || (n.t -= dt) > 0) return null; this.next = null; return this.slots[n.who].info.bot ? n : null; }
  private at(id: number) { return this.slots.findIndex((s) => s.info.id === id); }
  private anyOf(team: Team) { const l = this.talkers.filter((i) => this.slots[i].info.team === team); return l.length ? l[Math.floor(this.rnd() * l.length)] : -1; }
  private say(who: number, m: Moment, chance = 1) {
    if (this.quietFor > 0 || who < 0 || !this.talkers.includes(who) || !this.slots[who].info.bot || this.rnd() > chance) return;
    const s = this.slots[who], p = PERSONAS[s.info.name], old = m === 'goal' ? s.taunts?.onGoal : m === 'save' ? s.taunts?.onSave : m === 'lost' ? s.taunts?.onLoss : undefined;
    const fresh = (l?: string[]) => (l || []).filter((x) => !this.used.has(x)), own = fresh([...(p?.lines[m] || []), ...(old || [])]), all = p?.quiet ? [] : fresh(SHARED[m]);
    const from = own.length && (!all.length || this.rnd() < 0.65) ? own : all; if (!from.length) return;
    const text = from[Math.floor(this.rnd() * from.length)]; this.used.add(text); this.quietFor = GAP + (LATER[m] || 0); this.next = { who, text, t: LATER[m] || 0.15 };
  }
  kickoff() { if (this.kicks++ === 0) this.say(this.anyOf((1 - this.myTeam) as Team), 'kickoff'); }
  goal(g: Goal) {
    const them = (1 - g.team) as Team, scorer = g.own ? -1 : this.at(g.scorer), late = this.t - this.lastGoal[them]; this.row[g.team]++; this.row[them] = 0; this.lastGoal[g.team] = this.t;
    if (g.team === this.myTeam) { if (scorer >= 0 && this.talkers.includes(scorer) && this.rnd() < 0.5) this.say(scorer, 'goal'); else this.say(this.anyOf(them), this.row[g.team] >= 3 ? 'rattled' : 'concede'); return; }
    const who = scorer >= 0 && this.talkers.includes(scorer) ? scorer : this.anyOf(g.team); this.say(who, this.row[g.team] >= 3 ? 'streak' : late < 45 ? 'revenge' : 'goal');
  }
  save(id: number) { const i = this.at(id); if (i < 0) return; if (this.talkers.includes(i)) this.say(i, 'save', 0.7); else if (this.slots[i].info.me) this.say(this.anyOf((1 - this.myTeam) as Team), 'denied', 0.6); }
  demo(by: number, on: number) {
    const a = this.at(by), b = this.at(on); if (a < 0 || b < 0) return; const back = this.hitBy.get(a) === b; this.hitBy.set(b, a); if (back) this.hitBy.delete(a);
    if (this.talkers.includes(a)) this.say(a, back ? 'revenge' : 'demoGiven', 0.8); else this.say(b, 'demoTaken', 0.8);
  }
  clock(left: number, score: [number, number]) {
    if (this.warned || left > 60 || left < 50) return; this.warned = true; const t = (1 - this.myTeam) as Team, d = score[t] - score[this.myTeam]; this.say(this.anyOf(t), d > 0 ? 'lastAhead' : d < 0 ? 'lastBehind' : 'lastLevel');
  }
  overtime() { this.say(this.anyOf((1 - this.myTeam) as Team), 'overtime'); }
  over(winner: Team | -1) { if (winner !== -1) { if (this.quietFor < 8) this.quietFor = 0; this.say(this.anyOf((1 - this.myTeam) as Team), winner === this.myTeam ? 'lost' : 'won'); } }
}
