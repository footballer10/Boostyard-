// The game moved from its first address. Opening the old one goes to the new one and takes the saved progress along,
// in the part of the link after #, which browsers never send to a server.
const OLD = 'boostyard.fathomgame.workers.dev', NEW = 'https://playboostyard.pages.dev/', KEYS = ['boostyard.save', 'boostyard.ui', 'boostyard.settings', 'boostyard.board'], MARK = '#move=';
function moveHouse(): boolean {
  try {
    if (location.hostname === OLD) {
      const o: Record<string, string> = {}; for (const k of KEYS) { const v = localStorage.getItem(k); if (v) o[k] = v; }
      location.replace(NEW + location.search + (o['boostyard.save'] ? MARK + encodeURIComponent(JSON.stringify(o)) : '')); return true;
    }
    if (location.hash.startsWith(MARK)) {
      const o = JSON.parse(decodeURIComponent(location.hash.slice(MARK.length))) as Record<string, unknown>;
      // never overwrite progress that is already here
      if (!localStorage.getItem('boostyard.save')) for (const k of KEYS) if (typeof o[k] === 'string') localStorage.setItem(k, o[k] as string);
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch { /* a blocked or damaged store: just start normally */ }
  return false;
}
// Runs while loading, before any other part reads the saved progress. main.ts imports this file first.
export const leaving = moveHouse();
