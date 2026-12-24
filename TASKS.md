# Tasks
Order: feel first, then one arena + one car at final quality, then everything else. See CLAUDE.md for the brief.

- [x] Physics core ported from the reference and compared scenario by scenario (`tools/refcheck.ts`)
- [ ] Input, camera, match loop, first drivable build
- [ ] Arena + lighting + post (render/arena), cars + ball + garage (render/cars), effects (render/fx), sound (audio)
- [x] Physics tests (`tests/`)
- [ ] Bots: 8+ levels, personalities, teammates, bot-vs-bot checks
- [ ] Career data and rules, unlocks, stats, achievements, challenges
- [ ] Menus, HUD, settings, keyboard check
- [ ] Replays: goal replay, free camera, highlights
- [ ] Hoops, ice puck, power-up mode
- [ ] Training: free play, tutorials, 40+ drills
- [ ] Online: codes/links, three routes, rejoin, host handover, bots fill in
- [ ] Cloudflare Pages Functions + D1 (leaderboards, daily, share links)
- [ ] Performance pass, full play-through in a real browser
- [ ] Landing page card on footballer10.github.io

## NEXT STEP (paused 2026-12-24: weekly limit reached, resets 2026-12-28 13:00 UTC)
Seven helper agents were building separate parts when the limit hit. Their unfinished work is committed as it stood. Nothing below is verified unless it says so.
1. Carry on each part from the files in its folder (or resume the same helper if the session still has it):
   arena `src/render/arena` + `src/render/post.ts`; cars, ball, garage `src/render/cars` + `src/content/cosmetics.ts`; effects `src/render/fx` + `src/content/fxlist.ts`; sound `src/audio`; bots `src/bots` + `tools/league.ts`; career `src/career`; menus and HUD `src/ui`.
   The interfaces they must provide are the ones imported by `src/render/view.ts`, `src/game/session.ts`, `src/game/game.ts` and described in `src/game/api.ts`.
2. Failing test: `tests/modes.test.ts` "the ball only scores from above" (hoops: ball ends at |y| 2252, expected below 2125). Cause not found yet.
3. Still to write: `src/main.ts` (create Game + UI, connect hud), then the first run in a real browser. The game has NOT been run in a browser yet.
4. Career weaknesses must use the type in `src/bots/types.ts`. HUD needs the held power-up (`HudState.item`), hoops need a ring model and the item events need effects.
5. Then the first drivable build and the Cloudflare Pages steps in the chat for the owner.
Done and tested: physics (`tests/physics.test.ts`), air aim help (`tests/assist.test.ts`). Written, not yet run on screen: input, camera, match rules, recorder, session, replay viewer, puck, hoops, power-ups.

## Usage rule (owner, 2026-12-24)
Never go above 80% of the session limit. Check usage regularly; pause helpers and work before that point, push, and carry on after the session limit resets.
