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
- [x] Hoops, ice puck, power-up mode, demolition, king of the ball, homing ball
- [x] Training: free play, tutorials, 40+ drills
- [x] Online: codes/links, three routes, rejoin, host handover, bots fill in
- [ ] Cloudflare Pages Functions + D1 (leaderboards, daily, share links)
- [ ] Performance pass, full play-through in a real browser
- [ ] Landing page card on footballer10.github.io

## NEXT STEP
Everything in the brief exists and is live on https://playboostyard.pages.dev. Order of work:
A. Finishing: bots, round three done 2026-12-26 (L8+ in 1v1 rate touches with two small trained networks, L10 beats its old self 72%, L9 62%; every step L4 to L10 between 65% and 78%). Round four done 2026-12-26: 2v2 networks from L8 (about 60% v old), bots give way to a human team mate (bumps halved, wins unchanged), hard saves now a smooth curve L3 to L8. Still to do: half the goals against in 2v2 come with nobody back, fewer passes to a human than before (2.0 v 2.6 per 5 minutes), wrong side of the ball, fake challenges, air dribbles (3v3 network tried: unclear gain, off); owner's feedback on feel, camera, sound, smoothness; real internet test with two laptops; Safari and Edge; crowd chant and announcer moments by ear.
B. New, being built first: coach report after matches (what to improve + matching drill), shot of the day with a leaderboard, optional gamepad support, photo mode.
C1. CHOSEN BY THE OWNER (2026-12-25), DONE and live (watch scene pace and arena sounds on a real laptop; boss cars have their own paint in scenes now): visible solo ranks; career scenes with a rival showdown; extra polish (podium done, trick names on screen, crowd sounds per arena, three new arenas: reef, garden, volcano).
Done 2026-12-25: first lesson ends in a goal; rivals talk; time trials (8 courses, ghosts, boards, links). Checked 2026-12-26: `tools/trialfeel.ts` drives every course like a keyboard player (missed ring = +3 s, all courses can be finished), race link and board work on the live site, chatter works online. In progress: bots choose touches that do not strand them.
C2. Decals, number plates and toppers: done 2026-12-26 (left: try with two real computers online). More modes: demolition, king of the ball and homing ball done 2026-12-26 with a Game modes screen, three cups and the match of the day (left: play them on a real laptop and with two real computers; L9 and L10 are nearly equal there). Later idea: two players on one laptop (split screen).
D. Polish list: done so far: podium, arena sounds, boost sound per trail, trick names, colour-blind colours everywhere. Finish-line playthrough 2026-12-26: whole career twice (winning and losing), all menus at three sizes, all twists but Man Down in quick play, the new cups and modes, old and damaged saves; goal-corner camera fixed (`tools/camcorners.ts`). Full keyboard play-through of the career (win, lose, encore) and all menus done 2026-12-26; goal-corner camera fixed (tools/camcorners.ts); shop items can be ordered from the garage. Left: trail sounds need a listen by ear; a few camera views under the crossbar. All cups checked in the browser. Look and smoothness pass done 2026-12-26 (cars stand out from every floor, bigger goals, 60 pictures a second by default); left there: grass plain up close, goal cloud hides the goal when close.

## Usage rule (owner, 2026-12-24)
Never go above 80% of the session limit. Check usage regularly; pause helpers and work before that point, push, and carry on after the session limit resets.
