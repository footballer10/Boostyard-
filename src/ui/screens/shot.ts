import { sendScore } from '../../net/scores';
import { dailyShot, msToNextShot, shotBoard, shotDrill, shotKey, SHOT_MEDALS, SHOT_TRIES } from '../../training/daily';
import type { DailyShot } from '../../training/daily';
import { btn, chip } from '../controls';
import { h, plural } from '../dom';
import { icon, svg } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory, UI } from '../ui';
import { arenaName, mySlot } from './common';
import { boardList } from './modes';

export const shotToday = () => { const key = shotKey(), s = profile.ui.shot; return s?.key === key ? s : { key, best: 0, tries: 0 }; };
export const shotLine = () => { const t = shotToday(); return t.tries >= SHOT_TRIES ? `Your score today is ${t.best}.` : t.tries ? `Best so far ${t.best}. ${plural(SHOT_TRIES - t.tries, 'try', 'tries')} left.` : 'Ten tries. The best one counts.'; };
const medalOf = (n: number) => SHOT_MEDALS.filter((m) => n >= m).length;

async function playShot(ui: UI, practice: boolean) {
  const t = shotToday(), d = dailyShot(t.key); let o;
  try { o = await ui.play({ kind: 'drill', drill: shotDrill(t.key, t.tries, t.best, practice), title: 'Shot of the day', arena: d.arena, mode: 'soccar', minutes: 0, rules: d.rules, slots: [mySlot(0, 0)] }); } catch (e) { console.error(e); ui.toast('The shot could not start.', { kind: 'bad' }); ui.refresh(); return; }
  const r = o.drill as { score: number; tries?: number } | undefined; let up = false;
  if (r && !practice) { up = r.score > t.best; profile.ui.shot = { key: t.key, best: Math.max(t.best, r.score), tries: Math.min(SHOT_TRIES, Math.max(t.tries, r.tries ?? t.tries)) }; profile.commit(); profile.flush(); if (up) sendScore(shotBoard(t.key), profile.name, r.score); }
  ui.refresh(); if (up) { ui.sound('medal'); ui.toast(`New best: ${r!.score} points`, { kind: 'reward', icon: 'medal' }); }
}
// The attacking half from above: where the car and the ball start and where the ball is heading.
function plan(d: DailyShot) {
  const s = d.setup, X = (x: number) => 160 - x * 0.0366 /* game x points left when you face their goal */, Y = (y: number) => 214 - (y + 200) * 0.0366, bx = X(s.ball[0]), by = Y(s.ball[1]), cx = X(s.car[0]), cy = Y(Math.max(-1200, s.car[1])), vx = s.ball[3] || 0, vy = s.ball[4] || 0, v = Math.hypot(vx, vy), k = Math.min(58, 16 + v * 0.035), high = s.ball[2] > 300;
  const ex = bx + (-vx / (v || 1)) * k, ey = by - (vy / (v || 1)) * k, a = (Math.atan2(ey - by, ex - bx) * 180) / Math.PI;
  return svg('0 0 320 264', `<path fill="var(--ink-8)" d="M0 0h320v264H0z"/><path fill="var(--ink-6)" d="M10 264V58L42 26h236l32 32v206z"/><path fill="none" stroke="var(--dim)" stroke-width="2" d="M10 207h300M96 26v38h128V26"/><circle cx="160" cy="207" r="34" fill="none" stroke="var(--dim)" stroke-width="2"/>
    <path fill="var(--orange)" d="M127 8h66v18h-66z"/><path stroke="var(--chalk)" stroke-width="3" d="M125 26h70"/>
    ${v > 60 ? `<path d="M${bx} ${by}L${ex} ${ey}" stroke="var(--sun)" stroke-width="4"/><path transform="translate(${ex} ${ey}) rotate(${a})" fill="var(--sun)" d="M-1-7 11 0-1 7z"/>` : ''}
    ${high ? `<circle cx="${bx}" cy="${by}" r="15" fill="none" stroke="var(--chalk)" stroke-width="2" stroke-dasharray="4 4"/>` : ''}<circle cx="${bx}" cy="${by}" r="8" fill="var(--chalk)"/>
    <g transform="translate(${cx} ${cy}) rotate(${s.car[2] - 90})"><path fill="var(--blue)" d="M-7-12h14v24h-14z"/><path fill="var(--ink-9)" d="M-5-5H5v7H-5z"/></g>${s.car[1] < -1200 ? `<path fill="none" stroke="var(--blue)" stroke-width="2.500" d="m${cx - 6} ${cy + 16} 6 6 6-6"/>` : ''}`, 'sd-map');
}
export const shot: ScreenFactory = (ui): Screen => {
  const t = shotToday(), d = dailyShot(t.key), left = SHOT_TRIES - t.tries, m = medalOf(t.best), hours = Math.max(1, Math.round(msToNextShot() / 36e5)), board = boardList(shotBoard(t.key), t.best, 'Best shots today');
  const next = SHOT_MEDALS[m], body = h('div.sd', null,
    h('div.sd-l', null, plan(d), h('p.note', null, d.setup.ball[2] > 300 ? 'A ring around the ball means it starts high up.' : 'Seen from above. You are the blue car.')),
    h('div.sd-r.scroll', null, h('h2', null, d.name), h('p', null, d.text), h('div.bf-k', null, chip(arenaName(d.arena)), d.twist && chip(d.twist.name, 'sun', 'burst'), chip(`${d.setup.boost} boost`, '', 'bolt')), d.twist && h('p.sd-tw', null, d.twist.text),
      h('div.sd-s', null, h('span.md', { class: `m${m}` }, icon('medal')), h('b.num', null, t.best), h('span', null, h('b', null, t.tries ? 'Your best today' : 'No score yet'), h('small', null, left ? `${plural(left, 'try', 'tries')} left` : `New shot in ${plural(hours, 'hour')}`, next ? `. ${next} for ${['bronze', 'silver', 'gold'][m]}` : ''))),
      h('div.btns', { 'data-group': '' }, left > 0 && btn(t.tries ? 'Carry on' : 'Take the shot', () => void playShot(ui, false), { kind: 'primary', icon: 'play', first: true }), btn('Practise', () => void playShot(ui, true), { icon: 'target', first: !left, kind: left ? 'plain' : 'primary' })),
      h('p.note', null, 'A goal is 300 points. A faster ball adds up to 400, and scoring quickly adds up to 300. Everyone gets the same shot today. Practice does not count.'), board));
  return { el: ui.frame('Shot of the day', body, { kick: new Date(t.key + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) }) };
};
