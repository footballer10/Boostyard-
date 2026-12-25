import { leaving } from './move';
import { Game } from './game/game';
import { UI } from './ui/ui';
import { modeConfig } from './game/modes';

const app = document.getElementById('app')!;
app.innerHTML = '<canvas id="game"></canvas><div id="ui"></div>';
const css = document.createElement('style');
css.textContent = 'html,body{margin:0;height:100%;overflow:hidden;background:#0b1020;color:#fff}#game{position:fixed;inset:0;width:100%;height:100%;display:block}#ui{position:fixed;inset:0;pointer-events:none}#ui>*{pointer-events:auto}';
document.head.appendChild(css);

if (!leaving) try {
  const game = new Game(document.getElementById('game') as HTMLCanvasElement);
  const ui = new UI(document.getElementById('ui')!, game); game.hud = ui.hud; game.onPause = () => ui.openPause();
  // for automated play tests
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) (window as unknown as { boost: unknown }).boost = { game, ui, modeConfig };
  game.view.onLost = () => void ui.dialog({ title: 'The picture stopped', text: 'The browser switched the 3D graphics off. Your progress is saved. Load the page again to carry on.', buttons: [{ id: 'ok', label: 'Load again', kind: 'primary' }] }).then(() => location.reload());
  ui.start();
} catch (e) {
  console.error(e);
  app.innerHTML = '<p style="font:18px system-ui;max-width:32em;margin:20vh auto;padding:0 1em">Boostyard needs 3D graphics (WebGL 2), and this browser has it switched off or missing. Try the newest Chrome, Edge or Safari, and check that hardware acceleration is on in the browser settings.</p>';
}
