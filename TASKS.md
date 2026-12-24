# Tasks
Order: feel first, then one arena + one car at final quality, then everything else. See CLAUDE.md for the brief.

- [x] Physics core ported from the reference and compared scenario by scenario (`tools/refcheck.ts`)
- [x] Input, camera, match loop, first drivable build
- [x] Arena + lighting + post (render/arena), cars + ball + garage (render/cars), effects (render/fx), sound (audio)
- [x] Physics tests (`tests/`)
- [ ] Bots: 8+ levels, personalities, teammates, bot-vs-bot checks
- [x] Career data and rules, unlocks, stats, achievements, challenges
- [ ] Menus, HUD, settings, keyboard check
- [ ] Replays: goal replay, free camera, highlights
- [x] Hoops, ice puck, power-up mode
- [x] Training: free play, tutorials, 40+ drills
- [x] Online: codes/links, three routes, rejoin, host handover, bots fill in
- [ ] Cloudflare Pages Functions + D1 (leaderboards, daily, share links)
- [ ] Performance pass, full play-through in a real browser
- [ ] Landing page card on footballer10.github.io

## NEXT STEP
All parts exist and are on main. Remaining, in order:
1. Bots: finish league testing (level order), then plug `src/bots/rivals.ts` into quick match names and taunts if not done.
2. Play a full 5-minute match at every level in the browser and judge the feel; tune steering and camera with the owner's feedback.
3. Test online over the real internet (owner, two laptops) and Safari. Performance on a real M1.
4. Goal replay smoke looks dark in slow motion (`src/render/fx`); winners' camera; three cars are above the triangle budget (see `bake.ts` HALF).
5. Play through: cup, endless, shop purchase, saving a replay clip, settings export/import, keyboard check swaps, all 13 tutorials, all 45 drills (are they winnable, are medals fair?).
6. Owner sets up Cloudflare Pages and a D1 database bound as `DB` (leaderboards: `functions/api/scores.ts`). Share links for replays are not built.
7. Landing page card in footballer10.github.io once the game has an address.

## Usage rule (owner, 2026-12-24)
Never go above 80% of the session limit. Check usage regularly; pause helpers and work before that point, push, and carry on after the session limit resets.
