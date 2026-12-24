# Boostyard: brief and rules for every Claude session

BOOSTYARD (working title) is a car-soccer game for the browser that feels like Rocket League on a laptop keyboard. The two things that matter most, in order: it feels right to drive, and it looks great. It is mainly a single-player game against bots with a long, varied career, plus online matches with friends.

Use original names, cars, logos, arenas and sounds. Don't copy any Rocket League branding, models or maps.

## How to work
- Build the full game described here. Don't stop at a small demo and ask whether to continue.
- Order: (1) car and ball feel, (2) one arena and one car at final visual quality, (3) everything else. Tell the owner when the first two are strong and how to try them, and keep building while they test.
- The owner does not read .md files. Tell them anything they need to know or do in the chat, in full, in plain words.
- Commit and push to `main` often (standing permission from the owner). Keep the task list in `TASKS.md` and a short log of choices in `PROGRESS.md` so any new session can carry on.
- Speed (owner's request, 2026-12-24): go fast today and use the available usage. Independent parts may be built in parallel with subagents, with clear file ownership so they don't collide. Parallel work must never lower quality. Don't waste usage on reading huge files or repeating slow tests.
- If a usage limit is close, push everything, write the next step in `TASKS.md`, schedule a message to yourself with `send_later` for just after the limit's reset time, and tell the owner in one line. The owner may reset the limit themselves and tell you to carry on sooner.
- Play it in a real browser with real key presses and look at the screenshots. Passing tests does not prove it feels good. Say plainly what still feels or looks weak.
- You have full discretion to add mechanics, modes and polish beyond this brief, and to change what isn't fun. Tell the owner what you changed. Protect quality first: cut a feature before shipping it ugly or broken.
- This repository is public. Never commit secrets, personal details, or player, club or ratings data from the owner's private game.

## Start from what exists
- github.com/footballer10/arcade, folder `games/rocketsoccer`: the owner's earlier version, with wall driving, aerials, bots, replays and online prediction. Read its `NOTES.md`. Reuse what is good and replace what isn't. Its handling is simplified, so it is not the target.
- github.com/footballer10/New (private), folder `src/net`: rollback netcode and room codes. Reuse the networking code only, if it suits this better.
- github.com/ZealanL/RocketSim (MIT): an open-source simulation of Rocket League's physics. Use its car and ball logic and `src/RLConst.h` as the main reference. Port what is needed or compile it, whichever is more reliable. Keep its licence notice. Build our own arena shape; don't use the original game's collision meshes.
- Look online for free cars, stadium pieces, skies, effects, sounds, music and libraries wherever they beat making your own. Check Kenney's Car Kit and Racing Kit, Quaternius and Poly Haven. Only use assets whose licence allows this, and record source and licence in `CREDITS.md`.
- Suggested base: three.js, TypeScript and Vite. Build command `npm run build`, output `dist`.

## Feel (most important)
- Fixed physics at 120 steps a second with smooth drawing between steps. Response to a key press must feel instant.
- Starting values from RocketSim, in its units: gravity 650, car top speed 2300, supersonic from 2200, ball top speed 6000, boost drains 33.3 per second, boost acceleration about 992 on the ground and 1058 in the air, maximum car spin 5.5 rad/s, ball bounce 0.6, second jump or flip allowed up to 1.25 s after the jump, held jump up to 0.2 s, ball radius about 91, field 8192 by 10240 by 2048.
- Full move set: throttle, brake, reverse, speed-dependent steering, powerslide, short and long jump, double jump, flips in every direction, flip cancel, half flip, wavedash, wall and ceiling driving, landing recovery, aerials, air roll left and right, flip resets, dribbling, flicks, bumps, demolitions, small and full boost pads, and a kickoff.
- Ball hits depend on where and how fast the car strikes, including the extra hit force in the reference.
- Automated tests check measurable things: time to top speed, turning circle at several speeds, jump height, flip speed gain, time to reach the ceiling.
- Chase camera with ball cam, adjustable distance, height, angle, field of view, stiffness and shake.

## Keyboard controls (nobody has a mouse)
- Matches never need the trackpad. It is for menus only.
- Default: W/S throttle and reverse (pitch in the air), A/D steer (yaw in the air), Space jump, J boost, K powerslide and hold-to-air-roll, Q/E air roll left and right, L ball cam.
- Second layout with arrow keys for driving and the left hand for actions. Every key can be changed.
- Don't put boost on Shift: holding or tapping it can trigger Windows accessibility pop-ups. Avoid browser shortcuts too.
- Some cheap keyboards drop keys when several are held. Include a quick keyboard check and suggest a layout that works.
- Keys are on or off, so add light steering and air-control smoothing that keeps taps precise and holds strong, with a slider and an Off setting. Offer optional aerial assist for beginners, clearly marked and easy to turn off.

## Look
- Stylised, bold and polished. Chunky, shiny toy-like cars with strong silhouettes, readable team colours, wheels that spin and steer, and working suspension. No realistic people: crowds are simple shapes, lights and flags. (The owner's last 3D game looked bad because it tried realistic people.)
- A spectacular glowing arena: clean pitch, curved glass walls, lit goals, big sky, deep stadium lighting, reflections on the cars, tasteful bloom.
- Great effects: boost trails, supersonic streaks, ball impact rings, tyre smoke, huge goal explosions, slow-motion goal replays.
- Five arenas with different moods, such as sunset city, neon night, snowy mountain, desert canyon and orbital station. Same standard size and shape for fair play.
- Clean broadcast-style scoreboard and menus. The ball, boost amount and teammates are always easy to read.

## Bots (the main part of the game)
- Bots play by the same physics and controls as the player. No hidden speed or boost.
- At least 8 levels, from beginner to a bot that dribbles, passes, rotates and hits aerials. Difficulty comes from reaction, prediction, decisions and mechanics.
- Personalities: ball chaser, goalkeeper, demolisher, aerial specialist, dribbler, passer, boost thief. Named rivals each have a style, car and weakness you can learn.
- Teammate bots rotate, pass, and leave the ball when you call for it with quick commands.
- Run many bot-against-bot matches to check that levels are ordered correctly and bots don't get stuck.

## Career (the reason to keep playing)
- Climb from a rooftop league to a world championship through 8 divisions, each with a season, table, playoffs and a boss team with its own style.
- Sign, train and swap bot teammates with different strengths. Rivals remember results and return stronger.
- Every match has optional goals and some have twists: low gravity, fast ball, double boost, short match, no boost pads, bigger ball, a teammate missing, or starting a goal behind.
- Choices between matches: training, sponsor challenges, friendly cups and risk-reward contracts.
- XP and coins unlock original cars, paints, wheels, boost trails, goal explosions, arenas and titles. Cars look different but play fairly. Nothing costs real money.
- A skill rating matches bot strength to the player so games stay close, with a fixed-difficulty option.
- Endless mode after the career, daily and weekly challenges, special cups, achievements and detailed stats.

## Other modes
- Quick match: 1v1, 2v2, 3v3 with any mix of people and bots.
- Extra modes on the same physics: hoops, ice puck, and a power-up mode.
- Training: free play with ball reset, a tutorial for each mechanic, and 40 or more drills with medals for shooting, saving, aerials and dribbling.
- Local replays with free camera and saved highlights.

## Friends and lobbies
- Join by short code or link, up to 3v3, bots filling empty places. Play against friends or team up against bots. Your own car responds instantly on a normal connection. If someone drops, a bot takes over. No public matchmaking or anti-cheat.
- Reuse the party system in github.com/footballer10/arcade, folder `core`: direct WebRTC, a TURN server when needed, and a relay fallback for networks that block direct play, such as school Wi-Fi. Keep all three routes, rejoining after a drop, and host handover.
- The game still works alone if the online parts are down.

## Sound
Engine that follows speed, satisfying boost and hits, a crowd that rises near goal, and energetic licensed music in menus and replays.

## Performance
Most players have a MacBook Air (M1 or newer), some have ordinary Windows laptops. Hold 60 fps on an M1 Air in a 3v3 during a goal explosion without the fan-less laptop slowing down over a long session. Limit resolution on high-density displays, use automatic quality settings, and never let low frame rates change the physics. Must work in Chrome, Safari and Edge.

## Hosting and the landing page
- Cloudflare Pages connected to this repository, updating on every push to `main`. A normal name.pages.dev address is fine. Pages Functions with a D1 database (binding `DB`) for leaderboards, daily challenges and share links. The owner's other game (github.com/footballer10/New) is set up this way.
- As soon as the first version is worth driving, give the owner the exact Cloudflare steps in the chat so they can play it.
- When the game is live and tested, add it to the landing page: repository footballer10/footballer10.github.io, file `index.html`. Copy an existing card, with an 8:5 screenshot of exciting gameplay in `img`, the title, a one or two sentence description and the link. Check that the card opens the game.

## Finished means
The full career can be completed, driving and aerials feel right on a laptop keyboard, bots are fun at every level, friends can join by code, progress saves, there are no placeholder graphics, and it is live.
