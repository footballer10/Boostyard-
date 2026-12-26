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
A. Finishing: bots still to do: strong bots still concede from the wrong side of the ball (about 62% of L9's goals against, usually after their own ground shot or double jump; a 'lost it' retreat rule was tried and made it worse, so next try choosing touches that don't strand the bot; use tools/bots-spots.ts and tools/bots-why.ts); L6 v L5 and L10 v L9 under 65%; 50/50 blocks, fake challenges and air dribbles not built (double taps tried: no gain); dribbler under 3 carries per 5 minutes; hard saves jump from L4 to L5; owner's feedback on feel, camera, sound, smoothness; real internet test with two laptops; Safari and Edge; crowd chant and announcer moments by ear.
B. New, being built first: coach report after matches (what to improve + matching drill), shot of the day with a leaderboard, optional gamepad support, photo mode.
C1. CHOSEN BY THE OWNER (2026-12-25), DONE and live (watch scene pace and arena sounds on a real laptop; boss cars have their own paint in scenes now): visible solo ranks; career scenes with a rival showdown; extra polish (podium done, trick names on screen, crowd sounds per arena, three new arenas: reef, garden, volcano).
Done 2026-12-25: first lesson ends in a goal; rivals talk; time trials (8 courses, ghosts, boards, links). Checked 2026-12-26: `tools/trialfeel.ts` drives every course like a keyboard player (missed ring = +3 s, all courses can be finished), race link and board work on the live site, chatter works online. In progress: bots choose touches that do not strand them.
C2. Decals, number plates and toppers: done 2026-12-26 (left: try with two real computers online). More modes: demolition, king of the ball and homing ball done 2026-12-26 with a Game modes screen, three cups and the match of the day (left: play them on a real laptop and with two real computers; L9 and L10 are nearly equal there). Later idea: two players on one laptop (split screen).
D. Polish list: done so far: podium, arena sounds, boost sound per trail, trick names, colour-blind colours everywhere. Left: camera can sit behind the curved wall when the car is deep in a goal corner; trail sounds need a listen by ear.

## Usage rule (owner, 2026-12-24)
Never go above 80% of the session limit. Check usage regularly; pause helpers and work before that point, push, and carry on after the session limit resets.
