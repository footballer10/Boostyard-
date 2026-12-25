import { FILTERS, photoBox, photoPixels, svgMatrix } from '../../game/photo';
import type { FilterId, PhotoCam, PhotoSize } from '../../game/photo';
import { pad } from '../../input/pad';
import { h, put, wait } from '../dom';
import { svg } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory, UI } from '../ui';

interface PhotoGame { photo(): PhotoCam | null; endPhoto(): void }
const game = (ui: UI) => ui.game as unknown as PhotoGame;
const INK = '#0c1030', SUN = '#ffd12b', CHALK = '#f5f7ff';
// The frame: a chalk edge and the Boostyard mark on a slab with one round corner, like everything else in the game.
function drawFrame(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number) {
  const u = hh / 1080, b = 16 * u, s = 84 * u; g.save(); g.translate(x, y);
  g.fillStyle = CHALK; g.beginPath(); g.rect(0, 0, w, hh); g.rect(b, b, w - 2 * b, hh - 2 * b); g.fill('evenodd');
  g.font = `italic 900 ${50 * u}px Anybody, 'Arial Black', sans-serif`; g.textBaseline = 'middle'; const tw = g.measureText('Boostyard').width, W = s + 26 * u + tw + 44 * u, Y = hh - b - s;
  g.fillStyle = INK; g.beginPath(); g.moveTo(b, Y); g.lineTo(b + W - 34 * u, Y); g.quadraticCurveTo(b + W, Y, b + W, Y + 34 * u); g.lineTo(b + W, Y + s); g.lineTo(b, Y + s); g.fill();
  g.save(); g.translate(b, Y); g.scale(s / 64, s / 64);
  g.fillStyle = SUN; g.fill(new Path2D('M0 0v64h64V50H40C24 50 14 40 14 24V0z')); g.fillStyle = CHALK; g.beginPath(); g.arc(42, 22, 15, 0, 7); g.fill(); g.fillStyle = INK; g.fill(new Path2D('m42 14 7.6 5.5-2.9 9h-9.400l-2.9-9z')); g.restore();
  g.fillStyle = CHALK; g.fillText('Boostyard', b + s + 26 * u, Y + s * 0.53); g.restore();
}
export const photo: ScreenFactory = (ui): Screen => {
  const cam = game(ui).photo(), canvas = document.querySelector('canvas')!, mem = profile.ui.tab;
  let filter = (mem.photoFilter as FilterId) || 'none', frame = mem.photoFrame !== 'no', size: PhotoSize = mem.photoSize === 'double' ? 'double' : 'hd', help = true, busy = false, live = true;
  if (!FILTERS.some((f) => f.id === filter)) filter = 'none';
  const guide = h<HTMLCanvasElement>('canvas.ph-g'), flash = h('div.ph-f'), bar = h('div.ph-b'), fe = svg('0 0 1 1', '<filter id="photo-look" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1"><feColorMatrix type="matrix"/></filter>', 'ph-x');
  const matrix = fe.querySelector('feColorMatrix')!;
  // what will be cut off is darkened, the frame is drawn exactly as it will be saved
  const layout = () => {
    const W = canvas.clientWidth, H = canvas.clientHeight, k = Math.min(2, devicePixelRatio || 1), b = photoBox(size, W, H), g = guide.getContext('2d')!; guide.width = W * k; guide.height = H * k; const w = b.w * W * k, hh = b.h * H * k, x = (W * k - w) / 2, y = (H * k - hh) / 2;
    g.fillStyle = 'rgba(12,16,48,.72)'; g.beginPath(); g.rect(0, 0, W * k, H * k); g.rect(x, y, w, hh); g.fill('evenodd'); if (frame) drawFrame(g, x, y, w, hh);
  };
  const it = (keys: string[], text: string, padKey?: string, on = false) => h('span.ph-k', { class: on ? 'on' : '' }, keys.map((k, i) => h('kbd', { 'data-pad': padKey ? (i ? '-' : padKey) : undefined }, k)), h('span', null, text));
  const draw = () => {
    matrix.setAttribute('values', svgMatrix(FILTERS.find((f) => f.id === filter)!.m)); canvas.style.filter = filter === 'none' ? '' : 'url(#photo-look)';
    const [pw, phh] = photoPixels(size, canvas.clientWidth, canvas.clientHeight); layout(); bar.hidden = !help;
    put(bar, h('div', null, it(['W', 'A', 'S', 'D'], 'Move', 'Stick'), it(['↑', '↓', '←', '→'], 'Look', 'Right stick'), it(['Q', 'E'], 'Down, up', 'LB RB'), it(['Z', 'X'], 'Zoom in, out', 'RT LT')),
      h('div', null, it(['F'], `Filter: ${FILTERS.find((f) => f.id === filter)!.name.toLowerCase()}`, 'X'), it(['G'], `Frame: ${frame ? 'on' : 'off'}`, '▲'), it(['V'], `Size: ${pw} x ${phh}`, '▼'), it(['C'], 'Hide this help', 'Y'), it(['Enter'], 'Save the picture', 'A', true), it(['Esc'], 'Close', 'B')));
  };
  const save = async () => {
    if (busy || !cam) return; busy = true;
    try {
      await document.fonts?.load("italic 900 50px Anybody", 'Boostyard').catch(() => []); if (!live) return;
      const c = cam.shoot(size, filter); if (frame) drawFrame(c.getContext('2d')!, 0, 0, c.width, c.height);
      flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); ui.sound('select');
      const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png')); if (!b) throw new Error('no picture');
      const d = new Date(), n = (v: number) => String(v).padStart(2, '0'), a = h<HTMLAnchorElement>('a', { href: URL.createObjectURL(b), download: `boostyard-${d.getFullYear()}${n(d.getMonth() + 1)}${n(d.getDate())}-${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())}.png` });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); ui.toast('Picture saved', { kind: 'good', sub: 'It is in your downloads folder.' }); await wait(250);
    } catch (e) { console.error(e); ui.toast('The picture could not be saved.', { kind: 'bad', sub: 'Try the smaller size.' }); } finally { busy = false; }
  };
  const keep = () => { mem.photoFilter = filter; mem.photoFrame = frame ? 'yes' : 'no'; mem.photoSize = size; profile.commit(); draw(); ui.sound('move'); };
  const el = h('div.ph', null, fe, guide, flash, bar); addEventListener('resize', draw); draw();
  pad.menuKeys = { 0: 'Enter', 2: 'KeyF', 3: 'KeyC', 4: '', 5: '', 12: 'KeyG', 13: 'KeyV', 14: '', 15: '' }; pad.stickMoves = false;
  if (!cam) queueMicrotask(() => ui.back());
  return { el, scrim: 'none', music: ui.watching ? null : undefined, leave: () => { live = false; removeEventListener('resize', draw); canvas.style.filter = ''; pad.menuKeys = null; pad.stickMoves = true; game(ui).endPhoto(); },
    onKey: (e) => {
      if (e.code === 'Escape' || e.code === 'Backspace') return false; if (e.repeat) return true;
      if (e.code === 'KeyF') { filter = FILTERS[(FILTERS.findIndex((f) => f.id === filter) + 1) % FILTERS.length].id; keep(); } else if (e.code === 'KeyG') { frame = !frame; keep(); } else if (e.code === 'KeyV') { size = size === 'hd' ? 'double' : 'hd'; keep(); }
      else if (e.code === 'KeyC') { help = !help; draw(); } else if (['Enter', 'NumpadEnter', 'Space', 'KeyP'].includes(e.code)) void save();
      return true;
    } };
};
