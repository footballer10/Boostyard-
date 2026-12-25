// The eight divisions, their teams and bosses. All names are made up.
import type { ArenaId } from '../game/types';
import { STYLE_NAMES, STYLES, WEAKNESSES } from '../bots/types';
import { rng } from './rng';
import type { Size, Style, TeamInfo, Weakness } from './types';
export { STYLE_NAMES, STYLES, WEAKNESSES };

export interface Division {
  id: string; name: string; short: string; arena: ArenaId; level: number;      // level: the bot level this division suits, used as a gentle pull
  tagline: string; hook: string;                                                // hook: the story card on arrival
  sizes: Size[]; playoffSize: Size; bossSize: Size;
  piece: string;                                                                // the part of the Grand Kettle the boss holds
  title: string;                                                                // title won with promotion
  bossIntro: string; bossWin: string; bossAgain: string[];                      // bossAgain: taunts after you lose
  weaknessTip: string;
}
export const DIVISIONS: Division[] = [
  { id: 'rooftop', name: 'Rooftop League', short: 'Rooftops', arena: 'sunset', level: 2, tagline: 'Eight teams, one car park, no railings.',
    hook: 'Gran Torque runs the Boostyard, a garage on top of an old warehouse. Forty years ago her team won the Grand Kettle, the oldest cup in car soccer. She made tea in it, which upset people, so they took it apart and shared out the eight pieces. She would like it back. She has a spare car. You have a free evening.',
    sizes: [1, 1, 2, 1, 2, 2, 1], playoffSize: 2, bossSize: 2, piece: 'the lid', title: 'Rooftop Regular',
    bossIntro: 'Big Dolores has parked in front of the same goal for eleven years. She says it is not a hobby, it is a lifestyle. She has the lid of the Kettle and keeps toast under it.',
    bossWin: 'Dolores looks at the empty goal behind her for a long time. "Huh," she says, "it is quite wide, isn\'t it?" She hands you the lid. It smells of toast.',
    bossAgain: ['Back again? I haven\'t moved.', 'I brought a chair this time.', 'You are starting to feel like a neighbour.'],
    weaknessTip: 'Dolores loves her goal line, but once she is out of position she turns round very slowly. Shoot, follow it in, and hit the rebound before she is back.' },
  { id: 'dustbowl', name: 'Dustbowl Circuit', short: 'Dustbowl', arena: 'canyon', level: 3, tagline: 'Hot tyres, loud horns, sand in everything.',
    hook: 'The Dustbowl Circuit is played at the bottom of a canyon because nobody could be bothered to carry the goals any further. Matches here are bigger, so you need a third driver. Gran\'s advice: "Trust your team mates. If you can\'t, at least know where they are."',
    sizes: [2, 1, 2, 3, 1, 3, 2], playoffSize: 2, bossSize: 3, piece: 'the handle', title: 'Dust Devil',
    bossIntro: 'Rex Ruckus and the Wrecking Crew believe the ball is optional. They have flattened every team in the canyon and most of the signs. The Kettle\'s handle is welded to Rex\'s bumper.',
    bossWin: 'Rex laughs so hard his bonnet falls off, and the handle with it. "Nobody ever just drove round us before," he says. "It\'s genius."',
    bossAgain: ['Hold still next time. It\'s quicker.', 'That was my gentle setting.', 'I kept one of your wing mirrors. Hope that\'s all right.'],
    weaknessTip: 'The Wrecking Crew dive in on everything. Wait half a second, jump when they line you up, and there will be nobody left to defend.' },
  { id: 'neon', name: 'Neon Night League', short: 'Neon Night', arena: 'neon', level: 4.2, tagline: 'Kickoff at midnight. Sunglasses anyway.',
    hook: 'The city plays at night, under more lights than anyone needs. Your matches are on big screens now, and a very smooth man called Victor Vantage has sent flowers. His company owns half the teams above you. The card says: "Lovely hobby. Let me know when you are ready to stop."',
    sizes: [2, 1, 3, 2, 1, 2, 3], playoffSize: 3, bossSize: 2, piece: 'the spout', title: 'Night Shift',
    bossIntro: 'Miss Magpie has never collected a boost pad that was hers. She will empty your half of the pitch, wave, and leave. She also stole the spout. From the previous thief.',
    bossWin: 'Magpie puts the spout in your hand, then looks at her own empty glove. "Did you just... from me?" She seems proud. Check your pockets anyway.',
    bossAgain: ['Thanks for the boost. And the watch.', 'You left the corner pads out again. Careless!', 'I would feel bad, but I sold that.'],
    weaknessTip: 'Magpie leaves her goal to steal big boost pads. Live on the small pads, stay central, and shoot while she is shopping.' },
  { id: 'summit', name: 'Summit Series', short: 'Summit', arena: 'snow', level: 5.2, tagline: 'Thin air, thick gloves, big jumps.',
    hook: 'The Summit Series is played so high up that the clouds buy tickets. Everyone here is good in the air. Gran does not like heights and will be coaching by radio from the cable car station, next to the soup. "Jump early," she says. "And bring me back a spoon."',
    sizes: [2, 3, 1, 2, 3, 1, 3], playoffSize: 2, bossSize: 1, piece: 'the whistle', title: 'High Flyer',
    bossIntro: 'Astrid Altitude plays alone, because nobody else can breathe up there. One against one. She took the Kettle\'s whistle and blows it whenever she scores. It gets old quickly.',
    bossWin: 'Astrid lands, which is news in itself. "I forgot about the ground," she says. "It is nice. It has you on it." You get the whistle. The whole valley is grateful.',
    bossAgain: ['Fweeeet.', 'The view is better from up here.', 'You jump like someone reading the instructions.'],
    weaknessTip: 'Astrid jumps too soon, every time. Keep the ball low, let her sail over it, then go straight at the open goal.' },
  { id: 'golden', name: 'Golden Coast League', short: 'Golden Coast', arena: 'reef', level: 6.2, tagline: 'Sea view, clean cars, dirty tricks.',
    hook: 'Halfway. The Golden Coast has palm trees, valet parking and a pitch at the bottom of the sea. Victor Vantage came in person this time. He offered Gran a lot of money for the four pieces. She offered him tea. He looked at the cup and turned pale. Something about this Kettle worries him.',
    sizes: [3, 2, 1, 3, 2, 2, 3], playoffSize: 3, bossSize: 2, piece: 'the base', title: 'Golden Wheel',
    bossIntro: 'Silk and Satin Delacroix pass the ball so nicely that people clap when they are losing to them. They finish each other\'s sentences and each other\'s goals. The base of the Kettle holds up their aquarium.',
    bossWin: '"We were" "beaten," say the twins, "fair and" "square." They hand over the base. The fish have been moved somewhere better.',
    bossAgain: ['Lovely... effort.', 'You were always... one pass behind.', 'Shall we do it... again?'],
    weaknessTip: 'The twins need time to look elegant. Get close as soon as one of them receives the ball and the pretty passing falls apart.' },
  { id: 'redrock', name: 'Red Rock Nationals', short: 'Red Rock', arena: 'volcano', level: 7.2, tagline: 'The best in the country, inside a volcano.',
    hook: 'You are national news. Gran found an old photo: her winning team, forty years ago, and at the edge of the frame a small boy holding the oil can. It is Victor Vantage. "He was our mascot," says Gran. "He cried when they broke up the cup. I always wondered what became of him."',
    sizes: [3, 2, 3, 1, 2, 3, 1], playoffSize: 2, bossSize: 3, piece: 'the inner strainer', title: 'National Treasure',
    bossIntro: 'Coach Clockwork drills her Metronomes until they tick. Every turn is on time and every driver is where the plan says. She keeps the tea strainer in a safe, labelled "strainer".',
    bossWin: 'Clockwork studies her stopwatch. It has stopped. "You did something new," she says. "In the third minute. I wrote it down." The safe opens. It takes eleven seconds, as planned.',
    bossAgain: ['As expected. To the second.', 'You turned left. You always turn left.', 'I have your next match written down already.'],
    weaknessTip: 'The plan puts their defender a little too far across. The near post, the one closest to you, is always open. Aim there, every time.' },
  { id: 'grand', name: 'Grand Continental', short: 'Continental', arena: 'garden', level: 8.2, tagline: 'Every champion from everywhere, on one floating island.',
    hook: 'The Grand Continental: champions only. Vantage has bought the islands, the broadcast and the snack bar. Your team bus has been "accidentally" towed. Rivals you beat on the way up have started turning up with your colours painted on their faces. It turns out people like a team that makes tea.',
    sizes: [3, 2, 1, 3, 2, 3, 2], playoffSize: 3, bossSize: 1, piece: 'the brass feet', title: 'Grand Tourer',
    bossIntro: 'Nobody knows who drives the car called Echo. It arrives alone, dribbles through everybody and leaves without a word. The Kettle\'s brass feet hang from its mirror. One against one.',
    bossWin: 'The door of Echo opens. Out climbs the driver from Gran\'s old photo, second from the left. "Hello, Torque," she says. "Took you long enough to find someone." Gran needs a minute.',
    bossAgain: ['...', '...(It flashed its lights. Was that a joke?)', '...(There was a small thumbs-up in the window.)'],
    weaknessTip: 'Echo shoots badly when the ball is on its left. Do not dive in: stay between it and your goal, and steer it that way.' },
  { id: 'orbit', name: 'World Championship', short: 'Worlds', arena: 'orbital', level: 9.2, tagline: 'In orbit, because the Earth was fully booked.',
    hook: 'The final stage is a space station with a pitch in it. Seven pieces sit in a biscuit tin on Gran\'s lap. The eighth belongs to Victor Vantage, whose team has not lost in nine years. "Whatever happens," says Gran, "we are having tea up here." The station manager says kettles are not allowed. Gran is looking forward to that talk.',
    sizes: [3, 1, 2, 3, 2, 3, 3], playoffSize: 3, bossSize: 3, piece: 'the body of the Kettle', title: 'World Champion',
    bossIntro: 'The Constant: three perfect cars, no crowd noise allowed, nine years unbeaten. Vantage stands at the glass with the body of the Kettle under his arm. He is holding it the way a child holds a teddy.',
    bossWin: 'Nine years end with a small, polite bounce over the line. Vantage walks out on to the pitch and holds out the Kettle. "I only wanted to keep it safe," he says. Gran fits the pieces, fills it, and pours three cups. The first one goes to him.',
    bossAgain: ['The result was never in doubt.', 'Go home. It is a long way down.', 'Again? ...Nobody ever asks to play us again.'],
    weaknessTip: 'Nobody has rushed The Constant in nine years, so they have grown lazy at kickoff. Go flat out for the first touch and you can score before they wake up.' },
];

// id | name | short | motto | style | weakness | strength | main colour | trim | players (captain first)
const T: string[] = [
  // Rooftop League
  `gutter|Gutter Balls|GUT|If it rolls, we lose it|balanced|weakLeft|-1|#8d99ae|#edf2f4|Moss,Dribs,Puddle
pigeons|Pigeon Street|PIG|Crumbs before glory|chaser|overcommits|-0.7|#9d8189|#f4acb7|Coo Cooper,Flapjack,Beaky
antenna|Bent Antennas|ANT|Poor signal, great attitude|aerial|jumpsEarly|-0.35|#3a86ff|#ffd166|Static Sam,Fuzz,Dial
laundry|Laundry Day|LAU|We hang in there|keeper|slowTurnaround|0|#90e0ef|#ffffff|Peg Linen,Sock,Starch
skylight|Skylight Kings|SKY|Mind the glass|passer|nearPostGap|0.3|#ffb703|#023047|Pane,Ledge,Ray Beam
chimney|Chimney Sweeps|CHI|Up, out and over|chaser|sleepyKickoff|0.6|#2b2d42|#ef233c|Sootie,Flue,Cinders
watertower|Water Tower FC|WAT|Full tank, no brakes|thief|boostHungry|0.9|#0077b6|#caf0f8|Tank,Drip,Valve`,
  // Dustbowl Circuit
  `cactus|Cactus Huggers|CAC|It only hurts at first|chaser|overcommits|-1|#588157|#f2e8cf|Spike,Prickle,Ouch
mirage|The Mirage|MIR|Were we even there?|thief|boostHungry|-0.6|#e9c46a|#2a9d8f|Shimmer,Haze,Maybe
rattlers|Rattlers|RAT|You heard us coming|demo|weakLeft|-0.3|#bc6c25|#fefae0|Diamondback Di,Hiss,Coil
gasoline|Last Gas Station|GAS|Open late, close early|keeper|sleepyKickoff|0|#d62828|#fcbf49|Pump,Nozzle,Mags Filler
tumble|Tumbleweed United|TUM|We go where it blows|balanced|panicsUnderPressure|0.35|#d4a373|#606c38|Rolla,Drift,Breezy
vulture|Vulture Culture|VUL|Patience, then lunch|passer|weakAerial|0.6|#6d6875|#e5989b|Lurk,Circlin' Sue,Scrap
scorch|Scorch Marks|SCO|Fast now, sorry later|aerial|slowTurnaround|0.9|#e85d04|#370617|Blaze,Singe,Toasty`,
  // Neon Night League
  `arcadia|Token Losers|TOK|Insert coin to continue|balanced|sleepyKickoff|-1|#7209b7|#4cc9f0|Joystick Jo,Coin-Op,Tilt
noodle|Midnight Noodles|NOO|Extra spicy|dribbler|weakLeft|-0.65|#ff595e|#ffca3a|Ramona,Broth,Slurp
vinyl|Vinyl Nights|VIN|All killer, some filler|passer|slowTurnaround|-0.3|#10002b|#e0aaff|DJ Skip,Needle,B-Side
taxi|Off-Duty Taxis|TAX|Not stopping|chaser|overcommits|0|#ffd60a|#000814|Meter,Fare,U-Turn Ursula
static|Static Bloom|STA|Beautiful noise|aerial|jumpsEarly|0.35|#f72585|#3a0ca3|Hum,Petal,Volta
locksmiths|The Locksmiths|LOC|Nothing gets in|keeper|nearPostGap|0.6|#adb5bd|#212529|Tumbler,Latch,Bolt
glitch|Glitch Mob|GLI|It's a feature|demo|panicsUnderPressure|0.95|#00f5d4|#9b5de5|Nul,Crash,Ctrl Alt Dee`,
  // Summit Series
  `yodel|The Yodellers|YOD|Say it twice twice|passer|panicsUnderPressure|-1|#a7c957|#bc4749|Heidi Ho,Echo-Ho,Lay-Hee
fondue|Fondue Forks|FON|Don't drop it|dribbler|weakAerial|-0.6|#f4a261|#fffcf2|Gruy,Dunk,Melty
avalanche|Avalanche Risk|AVA|Quiet, quiet, LOUD|demo|sleepyKickoff|-0.3|#e0fbfc|#3d5a80|Rumble,Slab,Shh
snowplough|Ploughmen|PLO|Clear the way|chaser|overcommits|0|#ff9f1c|#2ec4b6|Grit,Salter,Shovel Sheila
huskies|Night Huskies|HUS|Pull together|balanced|weakAerial|0.35|#577590|#f9c74f|Yip,Sledge,Mush
icicle|Icicle Works|ICI|Sharp and hanging about|aerial|slowTurnaround|0.65|#48cae4|#03045e|Shard,Frosta,Drop
chalet|Chalet Ultras|CHA|Warm inside, cold outside|keeper|nearPostGap|0.9|#7f5539|#ede0d4|Log,Ember,Mitten`,
  // Golden Coast League
  `surf|Wipeout Club|WIP|Everybody falls|aerial|jumpsEarly|-1|#00b4d8|#ffafcc|Curl,Gnarl,Barrel Beth
yacht|Yacht Problems|YAC|Our other car is a boat|thief|panicsUnderPressure|-0.6|#ffffff|#1d3557|Anchorman Al,Jib,Regatta
sandbar|Sandbar Giants|SAN|Low tide, high hopes|keeper|sleepyKickoff|-0.25|#fcd5ce|#f08080|Dune,Castle,Moat
boardwalk|Boardwalk Hustle|BOA|Double or nothing|dribbler|overcommits|0.05|#ff006e|#ffbe0b|Shuffle,Ace,Three-Card Tia
lighthouse|Lighthouse Keepers|LIG|Look over there|passer|nearPostGap|0.35|#d00000|#f8f9fa|Beam,Foghorn Flo,Wick
gulls|Chip Shop Gulls|GUL|Yours? No. Ours|thief|boostHungry|0.65|#e9ecef|#fb8500|Squawk,Vinegar,Swoop
sunsetdr|Sunset Drivers|SUN|Slow burn, big finish|balanced|slowTurnaround|0.95|#f3722c|#577590|Dusk,Amber,Goldie Hour`,
  // Red Rock Nationals
  `quarry|Quarry Lane|QUA|Between a rock|demo|weakAerial|-1|#7d4f50|#f9dbbd|Boulder,Gravel,Chip
sidewind|Sidewinders|SID|Never straight|dribbler|weakLeft|-0.6|#606c38|#dda15e|Slink,Zig,Zag
thunder|Dry Thunder|DRY|All noise, some rain|chaser|overcommits|-0.25|#432818|#ffe6a7|Clap,Bolt Bolton,Drizzle
condor|Condor Patrol|CON|Nothing below us|aerial|jumpsEarly|0.05|#14213d|#fca311|Updraft,Talon,Glide
fossils|The Fossils|FOS|Old bones, new tricks|keeper|slowTurnaround|0.4|#cad2c5|#354f52|Rexine,Trilo,Bite
copper|Copper Line|COP|Straight to the point|passer|panicsUnderPressure|0.65|#b87333|#0b3d20|Wire,Ohm,Terminal Tess
badlands|Badlands Social|BAD|Lovely people. Terrible guests|demo|boostHungry|0.95|#9b2226|#e9d8a6|Rowdy,Trouble,Nice Kevin`,
  // Grand Continental
  `opera|Opera Phantoms|OPE|It isn't over yet|passer|slowTurnaround|-1|#590d22|#ffccd5|Aria,Basso,Encore
clocktower|Clocktower Eight|CLO|Every quarter hour|balanced|sleepyKickoff|-0.6|#495057|#ffd43b|Chime,Tick,Tock
matador|Red Cape|CAP|Missed us|dribbler|overcommits|-0.25|#c1121f|#fdf0d5|Olé Ollie,Flourish,Swish
fjord|Fjord Focus|FJO|Deep and cold|keeper|weakAerial|0.05|#1b4965|#bee9e8|Inlet,Skerry,Mist
bistro|Bistro Brawl|BIS|Compliments to the chef|demo|panicsUnderPressure|0.4|#386641|#f2e8cf|Whisk,Flambé Fay,Bill Please
aurora|Aurora Drift|AUR|Look up|aerial|weakLeft|0.7|#06d6a0|#7400b8|Lumen,Veil,Solara
vantage|Vantage Reserve|VAN|You have been noticed|thief|nearPostGap|1|#212529|#c9a227|Ledger,Margin,Audit`,
  // World Championship
  `comet|Comet Tails|COM|Back every 76 years|chaser|overcommits|-1|#4895ef|#f1faee|Halley Bop,Streak,Dusty
moonbase|Moonbase Rovers|MOO|One small bump|demo|slowTurnaround|-0.6|#dee2e6|#6c757d|Crater,Tranquil,Regolith
gravity|Gravity Optional|GRA|Down is a choice|aerial|jumpsEarly|-0.2|#7b2cbf|#80ffdb|Float,Tether,Upsy Daisy
satellite|Satellite Town|SAT|Always watching|passer|nearPostGap|0.1|#457b9d|#ffb703|Dish,Ping,Relay
blackhole|Event Horizon|EVE|Nothing gets out|keeper|sleepyKickoff|0.4|#03071e|#f48c06|Singularity Sal,Void,Pull
meteor|Meteor Shower|MET|Duck|demo|weakLeft|0.7|#dc2f02|#ffba08|Impact,Fireball Fern,Chunk
sunspot|Sunspot|SPO|Do not look directly at us|dribbler|boostHungry|1|#ffbe0b|#d00000|Corona,Flare,Eclipse`,
];
const BOSSES = `boss0|Dolores & Daughters|DOL|This goal is taken|keeper|slowTurnaround|1.3|#5f0f40|#fb8b24|Big Dolores,Little Dolores,Medium Dolores
boss1|The Wrecking Crew|WRE|Insurance not included|demo|overcommits|1.35|#ff5400|#1a1a1a|Rex Ruckus,Dent,Write-Off Wanda
boss2|Magpie's Parlour|MAG|Finders keepers|thief|boostHungry|1.4|#1b1b3a|#00f5ff|Miss Magpie,Sticky Fingers,Swipe
boss3|Altitude|ALT|Above all of you|aerial|jumpsEarly|1.4|#caf0f8|#5e60ce|Astrid Altitude,Nimbus,Cirrus
boss4|Silk & Satin|S&S|After you|passer|panicsUnderPressure|1.45|#ffc8dd|#cdb4db|Silk Delacroix,Satin Delacroix,Velvet Delacroix
boss5|The Metronomes|TIC|Tick. Tick. Goal|balanced|nearPostGap|1.5|#b08968|#212529|Coach Clockwork,Tempo,Adagio
boss6|Echo|ECH|...|dribbler|weakLeft|1.55|#0d1b2a|#e0e1dd|Echo,Reply,Silence
boss7|The Constant|CNS|Nine years. Zero defeats|balanced|sleepyKickoff|1.6|#f8f9fa|#c9a227|Prime,Axiom,Proof`;

const teams = new Map<string, TeamInfo>();
function parse(row: string, division: number, boss = false) {
  const [id, name, short, motto, style, weakness, strength, a, b, players] = row.trim().split('|');
  teams.set(id, { id, name, short, motto, style: style as Style, weakness: weakness as Weakness, strength: +strength, colors: [a, b], players: players.split(','), division, boss });
}
T.forEach((block, d) => block.split('\n').forEach((r) => parse(r, d)));
BOSSES.split('\n').forEach((r, d) => parse(r, d, true));
export const leagueTeams = (d: number) => [...teams.values()].filter((t) => t.division === d && !t.boss);
export const bossOf = (d: number) => teams.get('boss' + d)!;
export const allTeams = () => [...teams.values()];

const ADJ = 'Rusty,Electric,Lucky,Hollow,Velvet,Turbo,Sleepy,Iron,Paper,Crimson,Wobbly,Silent,Golden,Spare,Runaway,Frozen,Salty,Loud,Polite,Secret,Cosmic,Second-Hand,Fuzzy,Grumpy'.split(',');
const NOUN = 'Badgers,Lanterns,Pistons,Otters,Umbrellas,Rascals,Turnips,Wolves,Teapots,Sparks,Magnets,Foxes,Hinges,Marmots,Penguins,Anchors,Beavers,Doorbells,Falcons,Gears,Muffins,Tornadoes,Spanners,Walruses'.split(',');
const DRIVER = 'Biff,Juno,Pepper,Tango,Ziggy,Maple,Nettle,Rocco,Dizzy,Fern,Gizmo,Hattie,Indigo,Jinx,Kipper,Lolly,Mango,Nova,Otto,Pixel,Quill,Rumble,Sprout,Twig,Umber,Vex,Waffle,Yoyo,Zest,Bramble'.split(',');
const MOTTO = ['We practised once', 'Ask us about our van', 'Nobody told us the rules', 'Small team, big snacks', 'Always almost ready', 'Third time lucky', 'We came for the free parking', 'Loud and nearly right', 'Built from spare parts', 'Our mums think we are great'];
const HUES: [string, string][] = [['#e63946', '#f1faee'], ['#2a9d8f', '#e9c46a'], ['#8338ec', '#ffbe0b'], ['#fb5607', '#023047'], ['#118ab2', '#ffd166'], ['#ef476f', '#073b4c'], ['#606c38', '#fefae0'], ['#f15bb5', '#00bbf9'], ['#264653', '#f4a261'], ['#d90429', '#edf2f4']];
// Ids are either a named team or "gen:<seed>[:style]", which always makes the same team.
export function getTeam(id: string): TeamInfo {
  const t = teams.get(id);
  if (t) return t;
  const r = rng('team', id), style = id.split(':')[2] as Style, a = r.pick(ADJ), n = r.pick(NOUN);
  return { id, name: `${a} ${n}`, short: (a[0] + n.slice(0, 2)).toUpperCase(), motto: r.pick(MOTTO), style: STYLES.includes(style) ? style : r.pick(STYLES), weakness: r.pick(WEAKNESSES), strength: 0, colors: r.pick(HUES), players: r.shuffle(DRIVER).slice(0, 3), division: -1 };
}
export const teamExists = (id: unknown): id is string => typeof id === 'string' && (teams.has(id) || /^gen:[\w-]+(:\w+)?$/.test(id));

export const STYLE_TEXT: Record<Style, string> = {
  balanced: 'Does everything well and nothing silly.', chaser: 'Goes for every ball, all the time, even the bad ideas.', keeper: 'Stays home and guards the goal.', demo: 'Would rather hit you than the ball.',
  aerial: 'Lives in the air and loves a high ball.', dribbler: 'Carries the ball on the roof and flicks it past you.', passer: 'Always looking for a team mate in space.', thief: 'Empties your boost pads so you have nothing left.' };
export const STYLE_TIP: Record<Style, string> = {
  balanced: 'There is no easy way in, so win the small things, like kickoffs and rebounds.', chaser: 'Let them rush in, hang back a little, and pounce when they all miss.', keeper: 'Shoot often and follow up. Rebounds beat a good keeper.', demo: 'Keep moving and jump when they line you up. A missed ram is a free attack.',
  aerial: 'Do not feed them high balls you cannot reach yourself.', dribbler: 'Wait between the ball and your goal, then challenge.', passer: 'Stand in the passing lane, not on the ball.', thief: 'Learn the small boost pads and you will never miss the big ones.' };
export const WEAKNESS_NAMES: Record<Weakness, string> = { slowTurnaround: 'Slow to turn back', overcommits: 'Dives in on everything', boostHungry: 'Always out of boost', weakAerial: 'Poor in the air', nearPostGap: 'Open near post', panicsUnderPressure: 'Panics under pressure', jumpsEarly: 'Jumps too soon', weakLeft: 'Bad on the left side', sleepyKickoff: 'Slow at kickoff' };
export const WEAKNESS_TIP: Record<Weakness, string> = {
  slowTurnaround: 'After an attack they take ages to get back. Win the ball, hit it past them and go.', overcommits: 'They dive in on balls they cannot win. Wait a moment, then go round.',
  boostHungry: 'They leave their goal to fetch big boost pads. Shoot when they go.', weakAerial: 'High balls trouble them. Send it up and watch them wave at it.',
  nearPostGap: 'They stand too far across their goal. Aim for the near post, the one closest to you.', panicsUnderPressure: 'Get close when they have the ball. They rush it and give it away.',
  jumpsEarly: 'They jump too soon. Keep the ball low and it slips under them.', weakLeft: 'They shoot badly when the ball is on their left. Push them that way.', sleepyKickoff: 'They are half asleep at kickoff. Go flat out and take the first touch.' };
export const starsOf = (t: TeamInfo) => t.boss ? 5 : t.division < 0 ? 3 : Math.max(1, Math.min(5, Math.round(2.6 + t.strength * 2)));
