import type { Style, Weakness } from './types';
// Named characters the player meets again and again, and a pool of ordinary names. All invented for this game.
export interface Rival {
  id: string; name: string; style: Style;
  offset: number;                 // added to the level of the league or match they appear in
  weakness: Weakness; aggression: number;
  line: string;                   // who they are, in one line
  look: { body: string; paint: string; words: string };
  taunts: { greeting: string[]; onGoal: string[]; onSave: string[]; onLoss: string[] };
}
const R = (id: string, name: string, style: Style, offset: number, weakness: Weakness, aggression: number, line: string, body: string, paint: string, words: string,
  greeting: string[], onGoal: string[], onSave: string[], onLoss: string[]): Rival => ({ id, name, style, offset, weakness, aggression, line, look: { body, paint, words }, taunts: { greeting, onGoal, onSave, onLoss } });

export const RIVALS: Rival[] = [
  R('gasket', 'Granny Gasket', 'demo', 0.3, 'overcommits', 0.85, 'Retired bus driver. Has never once used the brakes on purpose.', 'bulwark', 'grape', 'old armoured van with a knitted roof cover',
    ['Buckle up, dear.', 'Mind the van.'], ['Next stop: your net!', 'Ding ding!'], ['Not on my route.', 'Service suspended.'], ['Well, that was the last bus.', 'I want a rematch and a biscuit.']),
  R('postbox', 'Pete Postbox', 'keeper', 0.2, 'nearPostGap', 0.2, 'Has guarded one goal for eleven years and collects shots like stamps.', 'brawler', 'cherry', 'bright red pickup, square and proud',
    ['Nothing gets past me. Mostly.', 'Post is closed today.'], ['Special delivery!', 'Signed for.'], ['Return to sender.', 'Wrong address.'], ['Lost in the post...', 'You found the slot. Well done.']),
  R('zuzu', 'Zuzu Zoom', 'chaser', 0, 'boostHungry', 0.95, 'If the ball moves, Zuzu is already behind it. Or past it.', 'kicker', 'sunny', 'tiny yellow hatch with giant exhausts',
    ['Go go go go go!', 'Is it kickoff yet? Now?'], ['Too slow, too slow!', 'Zoom!'], ['Mine! Also mine!', 'I was everywhere!'], ['I ran out of zoom.', 'Again! Again!']),
  R('bigsky', 'Big Sky Mabel', 'aerial', 0.4, 'slowTurnaround', 0.6, 'Crop duster pilot. Finds the ground a bit boring.', 'comet', 'cloud', 'white retro racer with painted clouds',
    ['Look up.', 'Clear skies today.'], ['Special air mail.', 'Smooth landing.'], ['Air traffic says no.', 'Denied at altitude.'], ['Grounded. For now.', 'Turbulence. Happens.']),
  R('pocket', 'Penny Pocket', 'thief', 0.1, 'panicsUnderPressure', 0.55, 'Your boost? What boost? Penny has never seen any boost.', 'kicker', 'ink', 'black hatch full of suspicious jingling',
    ['Nice pads. Shame if they vanished.', 'Just browsing!'], ['Finders keepers.', 'Pocketed.'], ['I will take that too.', 'Yoink.'], ['Fine, keep it.', 'You checked your pockets. Smart.']),
  R('waltz', 'Wanda Waltz', 'dribbler', 0.5, 'panicsUnderPressure', 0.5, 'Ballroom champion who carries the ball like a full teacup.', 'lumen', 'opal', 'pearl electric with ribbons of light',
    ['Shall we dance?', 'One, two, three...'], ['And bow.', 'That was the final step.'], ['Do not step on my toes.', 'I lead.'], ['You had better rhythm.', 'I spilled the tea.']),
  R('relay', 'Ray Relay', 'passer', 0.2, 'jumpsEarly', 0.4, 'Always looks for a friend. Even when alone.', 'dunebug', 'lime', 'open buggy with a flag on the back',
    ['Teamwork o\'clock.', 'Heads up, it is coming.'], ['Assist of the year.', 'Shared joy, double joy.'], ['Passed on. Safely.', 'Not today, friend.'], ['Nobody was open...', 'Good team, that.']),
  R('rusty', 'Rusty Nelson-Bolt', 'balanced', -0.2, 'sleepyKickoff', 0.5, 'Needs a minute to warm up. So does the car.', 'brawler', 'toffee', 'patched pickup with one door from another car',
    ['Hold on... engine is thinking.', 'Morning. Is it morning?'], ['See? She still runs.', 'Oil and patience.'], ['Got there in the end.', 'Old dog, old trick.'], ['Back to the garage.', 'I blame the cold.']),
  R('mosaic', 'Mo Mosaic', 'balanced', 0.5, 'weakLeft', 0.5, 'Tiles bathrooms by day and top corners by night.', 'talon', 'checkmate', 'checkered wedge, every tile perfect',
    ['I see the pattern.', 'Neat work, please.'], ['Perfect fit.', 'That corner needed one.'], ['No gaps here.', 'Sealed.'], ['A crack in the plan.', 'I missed a tile.']),
  R('thud', 'Doctor Thud', 'demo', 0.6, 'slowTurnaround', 0.9, 'Not a real doctor. Prescribes one bump twice a day.', 'bulwark', 'slate', 'grey van with a cartoon plaster on the bonnet',
    ['Next patient, please.', 'This may hurt a little.'], ['Fully cured.', 'Take two and call me.'], ['Just a check-up.', 'Bed rest for you.'], ['I need a second opinion.', 'Physician, repair thyself.']),
  R('echo', 'Echo Marsh', 'keeper', 0.6, 'overcommits', 0.45, 'Hears the ball before it is hit. Claims so, anyway.', 'lumen', 'emerald', 'silent green electric with a long shadow',
    ['I heard you coming.', 'Shh.'], ['Did you hear that? Goal.', 'Loud and clear.'], ['Heard it, saved it.', 'Quiet, please.'], ['I missed a note.', 'Silence... fine.']),
  R('kite', 'Kit Kite', 'aerial', 0.1, 'overcommits', 0.8, 'Jumps first. Asks where the ball is on the way up.', 'talon', 'bubblegum', 'pink wedge with streamers on the wing',
    ['Up up up!', 'Do not look down.'], ['Caught the wind!', 'Wheee!'], ['Swooped it.', 'Bird of prey!'], ['String snapped.', 'What goes up...']),
  R('ledger', 'Lena Ledger', 'balanced', 0.3, 'boostHungry', 0.3, 'Accountant. Knows exactly how much boost you have left.', 'kicker', 'gunmetal', 'spotless grey hatch, everything labelled',
    ['Your numbers look weak.', 'Let us review.'], ['That adds up.', 'Profit.'], ['Expense rejected.', 'Not in the budget.'], ['A loss. I will note it.', 'Rounding error.']),
  R('jamjar', 'Jimmy Jamjar', 'chaser', -0.3, 'overcommits', 1, 'Eight cups of tea before breakfast. Then a match.', 'dunebug', 'sunny', 'sticky orange buggy',
    ['Hello hello hello!', 'Ready? I am so ready.'], ['Sticky fingers!', 'Spread the word!'], ['Lid on!', 'Jammed it!'], ['I crashed. Sugar crash.', 'One more cup, then rematch.']),
  R('vault', 'Vera Vault', 'keeper', 0.4, 'weakAerial', 0.15, 'Bank guard. Very low doors, very strong walls.', 'bulwark', 'silver', 'silver armoured van with a round vault door',
    ['Opening hours: never.', 'State your business.'], ['Withdrawal made.', 'Interest is high today.'], ['Access denied.', 'Locked.'], ['You had the code.', 'Someone left it open...']),
  R('noodle', 'Nico Noodle', 'dribbler', 0, 'overcommits', 0.7, 'Long, twisty runs that sometimes even end at the right goal.', 'comet', 'twotone', 'two-tone diner car with a chopstick aerial',
    ['Slurp.', 'Watch the wiggle.'], ['Al dente!', 'Twirled it in.'], ['Tangled you up.', 'No soup for you.'], ['Overcooked it.', 'I lost the thread.']),
  R('magpie', 'Maggie Magpie', 'thief', 0.5, 'weakLeft', 0.6, 'Loves shiny things: big pads, trophies and your hubcaps.', 'talon', 'cloud', 'black and white wedge covered in tiny mirrors',
    ['Ooh. Shiny.', 'Is that yours? Was it?'], ['One for the nest.', 'Glitter!'], ['I collect those.', 'Mine now.'], ['Drop the hubcap, Maggie.', 'I will be back for it.']),
  R('metro', 'Metro Gnome', 'passer', 0.5, 'panicsUnderPressure', 0.45, 'Garden ornament with perfect timing. Tick, tock, tap-in.', 'kicker', 'racer', 'green hatch with a tiny pointed hat',
    ['Tick.', 'On the beat, please.'], ['Tock.', 'Right on time.'], ['Off beat, sorry.', 'Not in this bar.'], ['I lost count.', 'Syncopated... rude.']),
  R('avalanche', 'Ava Lanche', 'demo', 0.2, 'jumpsEarly', 0.8, 'Starts slow, ends on top of you.', 'brawler', 'cloud', 'snow plough pickup, white and huge',
    ['Heard that rumble?', 'Watch the slope.'], ['Buried it.', 'Slide!'], ['Snowed in.', 'Path closed.'], ['Melted.', 'Spring came early.']),
  R('parcel', 'Priya Parallax', 'aerial', 0.7, 'nearPostGap', 0.55, 'Astronomer. Reads a bouncing ball like a night sky.', 'nimbus', 'ink', 'dark hauler sprinkled with stars',
    ['The stars look good. For me.', 'Trajectory confirmed.'], ['As predicted.', 'Shooting star.'], ['Orbit corrected.', 'Eclipse.'], ['New data. Interesting.', 'I must recalculate.']),
  R('tumble', 'Tess Tumbleweed', 'balanced', 0, 'slowTurnaround', 0.65, 'Rolls into town, scores, rolls out. Sometimes forgets to roll back.', 'dunebug', 'dunecamo', 'dusty tube buggy, more dust than paint',
    ['Dusty in here.', 'Just passing through.'], ['Gone with the wind.', 'Yee and also haw.'], ['Blocked the road.', 'Not in my town.'], ['Rolling on.', 'Wind changed.']),
  R('fuse', 'Freya Fuse', 'chaser', 0.4, 'panicsUnderPressure', 0.9, 'Short fuse, long throw-ins. Fireworks inspector.', 'comet', 'cherry', 'red retro racer with a glowing tail',
    ['Lit.', 'Stand well back.'], ['BOOM.', 'That one had glitter in it.'], ['Defused.', 'Pfft.'], ['Damp powder.', 'I need a new match.']),
  R('sable', 'Sable Quill', 'dribbler', 0.8, 'weakLeft', 0.55, 'Writes a signature on the pitch before every goal.', 'nimbus', 'grape', 'purple hauler with fine gold lines',
    ['Let me sign that for you.', 'Chapter one.'], ['The end.', 'Full stop.'], ['Edited out.', 'Plot twist.'], ['A sad chapter.', 'I will rewrite this.']),
  R('anchor', 'Captain Anchor', 'keeper', 0.8, 'slowTurnaround', 0.35, 'Harbour master. Ships and shots both stop here.', 'bulwark', 'racer', 'navy van with brass portholes',
    ['All stop.', 'Harbour is closed.'], ['Full steam!', 'Land ahoy.'], ['Moored.', 'Not past the breakwater.'], ['We are taking on water.', 'Abandon ship. Politely.']),
  R('orbit', 'Otto Orbit', 'aerial', 0.9, 'boostHungry', 0.6, 'Six months in space. Still not used to floors.', 'nimbus', 'silver', 'silver hauler with a dish on the roof',
    ['Gravity? Optional.', 'Mission control says hi.'], ['One small tap...', 'Docked.'], ['Re-entry refused.', 'Houston is happy.'], ['We have a problem.', 'Back to the simulator.']),
  R('chorus', 'Cora Chorus', 'passer', 0.8, 'nearPostGap', 0.5, 'Conducts her team with her indicators.', 'lumen', 'bubblegum', 'rose electric that glows in time with the music',
    ['From the top, everyone.', 'And... breathe.'], ['Harmony!', 'Encore?'], ['Wrong key.', 'Rest, two bars.'], ['Flat at the end.', 'More rehearsal.']),
  R('zero', 'Zero Nine', 'thief', 0.9, 'overcommits', 0.7, 'A vending machine that learned to drive. Never gives change.', 'lumen', 'slate', 'matte electric with a coin slot',
    ['INSERT BOOST.', 'SELECT YOUR DEFEAT.'], ['THANK YOU FOR YOUR PURCHASE.', 'ITEM DISPENSED.'], ['OUT OF ORDER.', 'SELECTION UNAVAILABLE.'], ['PLEASE SHAKE MACHINE.', 'REFUND ISSUED.']),
  R('crown', 'Queen Quasar', 'balanced', 1, 'overcommits', 0.6, 'World champion nine times. Counts out loud.', 'nimbus', 'opal', 'pearl hauler with a crown of lights',
    ['You may approach.', 'Ten sounds nice, does it not?'], ['As it should be.', 'Applaud.'], ['Denied, by order.', 'Off with that ball.'], ['Long live... you.', 'Keep my seat warm.']),
];
export const rivalById = (id: string) => RIVALS.find((r) => r.id === id);

export const BOT_NAMES: string[] = [
  'Biscuit', 'Turnip', 'Sprocket', 'Waffles', 'Dizzy', 'Pickle', 'Bramble', 'Toast', 'Wobble', 'Pebble', 'Marmalade', 'Clank', 'Tofu', 'Gizmo Jones', 'Lugnut', 'Pancake', 'Mittens', 'Skidmark Sue', 'Barnaby', 'Crumpet',
  'Noggin', 'Doodle', 'Flapjack', 'Muffler', 'Captain Oops', 'Pudding', 'Tangle', 'Hubcap', 'Rascal', 'Snorkel', 'Fidget', 'Beans', 'Lollipop', 'Ziggy', 'Moss', 'Kettle', 'Wrench', 'Tater', 'Bubbles', 'Dash Dudley',
  'Sir Honk', 'Cricket', 'Pogo', 'Gravel', 'Nettle', 'Jellybean', 'Scoot', 'Wiggles', 'Chutney', 'Fender Bender', 'Mango', 'Tumble', 'Socks', 'Bumble', 'Otis', 'Cheddar', 'Piston Pam', 'Twig', 'Spud', 'Gherkin',
  'Lefty', 'Dottie', 'Hiccup', 'Radish', 'Boop', 'Clutch Carla', 'Drizzle', 'Fizz', 'Mopsy', 'Nutmeg', 'Ollie Oilcan', 'Plonk', 'Quack', 'Rumpus', 'Squeak', 'Tinker', 'Udo', 'Velcro', 'Wilma Wheel', 'Yodel',
];
