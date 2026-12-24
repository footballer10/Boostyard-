# Log of choices
- Physics is a TypeScript port of RocketSim (not WASM): small state, easy to rewind for online play, no build risk. `tools/refcheck.ts` compares it with a native build of RocketSim on a flat plane; car paths stay within a few units over several seconds.
- One deliberate difference: steering and engine take effect in the same tick as the key press (the reference has one tick of delay).
- The arena is a signed distance field (`src/sim/arena.ts`), our own shape. Physics, bots and drawing all use it. No mesh edges, so the ball never bounces oddly on seams.
- All cars share one hit box; looks never change physics.
- Units: game units (1 cm, z up, left-handed) in sim; metres, y up in three.js. Convert only with `src/render/space.ts`.
