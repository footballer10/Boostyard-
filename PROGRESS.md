# Log of choices
- Physics is a TypeScript port of RocketSim (not WASM): small state, easy to rewind for online play, no build risk. `tools/refcheck.ts` compares it with a native build of RocketSim on a flat plane; car paths stay within a few units over several seconds.
- One deliberate difference: steering and engine take effect in the same tick as the key press (the reference has one tick of delay).
- The arena is a signed distance field (`src/sim/arena.ts`), our own shape. Physics, bots and drawing all use it. No mesh edges, so the ball never bounces oddly on seams.
- All cars share one hit box; looks never change physics.
- Units: game units (1 cm, z up, left-handed) in sim; metres, y up in three.js. Convert only with `src/render/space.ts`.
- Online: host runs the real match; guests predict the whole match and correct from host pictures (`src/net/play.ts`, `state.ts`). Lobby, rejoin and handover in `src/net/lobby.ts`; connection routes copied from the arcade repo (`src/net/transport`). `?net=local` links tabs of one browser for tests. Checked with three tabs: join, match, host leaves, next player hosts. NOT yet checked over the real internet.
- Training drills and tutorials are data in `src/training/catalog.ts`; `runner.ts` plays them. Career logic: `src/career/index.ts`.
- Hosting: Cloudflare Pages project `playboostyard` (https://playboostyard.pages.dev), built from main, D1 `boostyard` bound as DB. The first address, a Worker at boostyard.fathomgame.workers.dev (`wrangler.jsonc`, `worker/`), forwards to it with the saved progress (`src/move.ts`). boostyard.pages.dev belongs to someone else: never link to it.
