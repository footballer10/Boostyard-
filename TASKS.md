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
Everything in the brief exists and is live on https://playboostyard.pages.dev. Order of work:
A. Finishing: bots still to do: open play of levels 9-10 (they concede from the wrong side of the ball; deliberate double taps, air dribbles, 50/50s), L5 v L4 and L9 v L8 too close, dribbler and passer styles not obvious, aerial style costs too much strength, hard saves jump from L4 to L5; owner's feedback on feel, camera, sound, smoothness; real internet test with two laptops; Safari and Edge; crowd chant and announcer moments by ear.
B. New, being built first: coach report after matches (what to improve + matching drill), shot of the day with a leaderboard, optional gamepad support, photo mode.
C1. CHOSEN BY THE OWNER (2026-12-25), DONE and live (watch scene pace and arena sounds on a real laptop; boss cars have their own paint in scenes now): visible solo ranks; career scenes with a rival showdown; extra polish (podium done, trick names on screen, crowd sounds per arena, three new arenas: reef, garden, volcano).
C2. Later ideas: time trials with a ghost car; decals, number plates and toppers; more modes (homing ball, demolition derby, king of the ball); two players on one laptop (split screen).
D. Polish list: done so far: podium, arena sounds, boost sound per trail, trick names, colour-blind colours everywhere. Left: camera can sit behind the curved wall when the car is deep in a goal corner; trail sounds need a listen by ear; first lesson could end in a goal.

## Usage rule (owner, 2026-12-24)
Never go above 80% of the session limit. Check usage regularly; pause helpers and work before that point, push, and carry on after the session limit resets.
