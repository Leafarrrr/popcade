// The champions: every map has a boss of its own for the last fight of a run, 6-3. A champion brings more
// moves with each token the run is played with, and the moves stack: one with the White Token, three with
// the Green, five with the Purple and all seven with the Black. With the Gold Token someone else takes the
// fight. The rules are in engine.js, and how many moves each token brings is in content.js (TOKENS).
//
// The moves follow one pattern on every map, so a player learns what each token brings:
//   1 White   a signature move              5 Purple  stones of its own kind
//   2 Green   a second move on a timer      6 Black   at half the goal, a move gets stronger
//   3 Green   it punishes a habit           7 Black   one big move in the last 30 seconds
//   4 Purple  it goes after crowns, boosters, Blockprints or coins

export const CHAMPS = [
  {
    id: 'king', map: 'classic', name: 'The Block King',
    moves: ['decree', 'guards', 'bow', 'confiscate', 'knighted', 'longlive', 'allhail'],
    hello: 'Bow before the Block King!', bye: 'My crown! My beautiful crown!', gloat: 'Kneel! Kneel, I say!',
    hint: 'Keep the lights on. Please.', dazed: 'Did someone just touch my crown?', cut: 'Bow before the Bl',
  },
  {
    id: 'rivet', map: 'tower', name: 'Rivet',
    moves: ['newfloor', 'girder', 'wreck', 'coffee', 'cement', 'doubleshift', 'topping'],
    hello: 'Mind your head! Big build today!', bye: 'Clocking out! Ow, my bolts…', gloat: 'Another floor, done and dusted!',
    hint: 'Don’t stay late. He works the night shift.', dazed: 'Who was driving my crane?', cut: 'Mind your he',
  },
  {
    id: 'mouse', map: 'donut', name: 'Sprinkles',
    moves: ['nibble', 'door', 'crumbs', 'stash', 'sugar', 'sugarrush', 'bigbite'],
    hello: 'It’s not a hole, it’s my front door!', bye: 'Okay, okay! Have a crumb!', gloat: 'Mmm, crunchy!',
    hint: 'Did you hear that? Two knocks.', dazed: 'Who keeps knocking on my door?', cut: 'It’s not a hole, it’s my fr',
  },
  {
    id: 'sweetheart', map: 'heart', name: 'Sweetheart',
    moves: ['heartbeat', 'holdhand', 'tears', 'bemine', 'candy', 'heartache', 'dontgo'],
    hello: 'You came back! Stay forever!', bye: 'You’re breaking my heart!', gloat: 'Yay! Now you have to stay!',
    hint: 'Go, quickly. Before he comes back.', dazed: '…who was that?', cut: 'You came back! Stay for',
  },
  {
    id: 'stoplight', map: 'crossroads', name: 'Stoplight',
    moves: ['redlight', 'traffic', 'oneway', 'toll', 'roadblock', 'rushhour', 'gridlock'],
    hello: 'Halt! Wait for the green!', bye: 'Fine! Green light! Go, go!', gloat: 'Road closed!',
    hint: 'If my lights ever go out, don’t cross.', dazed: 'Who turned off my lights?', cut: 'Halt! Wait for the gr',
  },
  {
    id: 'twins', map: 'zigzag', name: 'Spark & Splash',
    moves: ['turns', 'paintfight', 'tattle', 'finders', 'fort', 'teamup', 'switcheroo'],
    hello: 'Red is best! No, blue is best!', bye: 'This is YOUR fault! No, YOURS!', gloat: 'We win! I mean, I win!',
    hint: '…for once, we agree. Don’t play the gold one.', dazed: 'Did you see that? …Yes.', cut: 'Red is be',
  },
  {
    id: 'mochi', map: 'jumbo', name: 'Mochi',
    moves: ['knock', 'catnap', 'donttouch', 'iffits', 'hairballs', 'zoomies', 'stretch'],
    hello: 'Mrrrow.', bye: 'Mrrp…', gloat: 'Purrrrr.',
    hint: '…', dazed: 'Hsss!', cut: 'Mrr',
  },
  {
    id: 'bandit', map: 'jackpot', name: 'Bandit',
    moves: ['spin', 'paytoplay', 'hotstreak', 'cashout', 'leadcoins', 'loaded', 'spintowin'],
    hello: 'Step right up! The odds are fair!', bye: 'Okay, okay, you hit the jackpot!', gloat: 'The house always wins!',
    hint: 'Between you and me, kid? I’m not the house.', dazed: 'Who rigged my reels?', cut: 'Step right up! The od',
  },
];
export const CHAMP = Object.fromEntries(CHAMPS.map((c) => [c.id, c]));
export const CHAMP_OF_MAP = Object.fromEntries(CHAMPS.map((c) => [c.map, c]));
/** The champion of a map, as the end screen names it: "Block King", "Sweetheart". */
export const champName = (map) => (CHAMP_OF_MAP[map] || CHAMP_OF_MAP.classic).name.replace(/^The /, '');

/** What each move is called, what it does, and what the champion shouts when it does it. */
export const MOVES = {
  // The Block King
  decree: { name: 'Royal Decree', text: 'Every 4th tray he bans the pattern you’ve cleared most. For that tray it scores nothing.', shout: 'By royal decree!' },
  guards: { name: 'On Guard!', text: 'A guard stands on the board, and nothing can be placed on him. Every 2nd tray he marches; footprints show where.', shout: 'Guard, march!' },
  bow: { name: 'Bow!', text: 'Use a booster and every block in your tray makes a quarter turn.', shout: 'Bow!' },
  confiscate: { name: 'Confiscated!', text: 'He locks your newest crown in a cage on the board. It does nothing until you clear a line through the cage.', shout: 'Confiscated!' },
  knighted: { name: 'Knighted', text: 'Every 3rd tray he knights 2 of your squares, and they turn to stone.', shout: 'Arise, Sir Square!' },
  longlive: { name: 'Long Live the King', text: 'At half the goal another guard arrives, and the guards march every tray.', shout: 'Guards! GUARDS!' },
  allhail: { name: 'All Hail!', text: 'In the last 30 seconds every crown bows to him and stops working, except one you freed from his cage.', shout: 'All hail the King!' },
  // Rivet
  newfloor: { name: 'New Floor', text: 'Every 3rd tray the tower grows: everything moves up a row, and a concrete floor with one gap fills the bottom. Concrete scores nothing.', shout: 'New floor coming up!' },
  girder: { name: 'Girder Drop', text: 'Every 2nd tray a girder 3 squares tall drops down the column under his hook. Girders score nothing.', shout: 'Mind your head!' },
  wreck: { name: 'Wrecking Ball', text: 'Stack into the top 3 rows and his wrecking ball knocks out your highest row next tray, with no score.', shout: 'Too high! Wrecking ball!' },
  coffee: { name: 'Coffee Break', text: 'Your newest Blockprint takes a coffee break (with none, your newest crown does): it does nothing until you clear 2 lines at once.', shout: 'Coffee break!' },
  cement: { name: 'Cement Mixer', text: 'Every 3rd tray he pours cement into the 3 lowest gaps, and it sets into stone.', shout: 'Fresh cement!' },
  doubleshift: { name: 'Double Shift', text: 'At half the goal: a new floor every 2nd tray, and 2 girders at a time.', shout: 'Double shift!' },
  topping: { name: 'Topping Out', text: 'In the last 30 seconds the tower grows two floors at once.', shout: 'Topping out!' },
  // Sprinkles
  nibble: { name: 'Nibble', text: 'Every 2nd tray he eats 2 of your squares next to the hole, with no score. He sniffs at them a tray before.', shout: 'Nom nom!' },
  door: { name: 'Door Shut', text: 'Every 4th tray he shuts his door for 2 trays: lines stop jumping over the hole.', shout: 'Door’s shut!' },
  crumbs: { name: 'Crumbs', text: 'A block that clears nothing drops a crumb next to it. Crumbs score nothing.', shout: 'Crumbs!' },
  stash: { name: 'Stash', text: 'He steals one of your boosters into his hole. Clear a line that jumps the hole to get it back.', shout: 'Mine now!' },
  sugar: { name: 'Sugar Cubes', text: 'Every 3rd tray he rolls 2 sugar cubes out of the hole. They’re hard as stone.', shout: 'Sugar cubes!' },
  sugarrush: { name: 'Sugar Rush', text: 'At half the goal he goes hyper: he nibbles every tray, 3 squares at a time.', shout: 'SUGAR RUSH!' },
  bigbite: { name: 'Big Bite', text: 'In the last 30 seconds he eats a whole quarter of the Donut, with no score. Teeth marks show which, a tray before.', shout: 'Big bite!' },
  // Sweetheart
  heartbeat: { name: 'Heartbeat', text: 'Her heart beats every 2nd tray. Clears between beats score half.', shout: 'Ba-dum!' },
  holdhand: { name: 'Hold My Hand', text: 'Every 3rd tray she holds one block in your tray. You can’t place it until you clear a line.', shout: 'Hold my hand!' },
  tears: { name: 'Tears', text: 'Clear 3 or more lines at once and she cries: 2 tears land on the board. Tears score nothing.', shout: 'Waaah!' },
  bemine: { name: 'Be Mine', text: 'Every 3rd tray she sends one of your crowns a Valentine. It’s too busy reading to work for 2 trays.', shout: 'Be mine!' },
  candy: { name: 'Candy Hearts', text: 'Every 3rd tray 2 candy hearts land on the board. They’re hard as stone.', shout: 'Candy for you!' },
  heartache: { name: 'Heartache', text: 'At half the goal her heart sinks: it beats only every 3rd tray.', shout: 'My heart…' },
  dontgo: { name: 'Don’t Go!', text: 'In the last 30 seconds she holds every block of a tray but one. Each line you clear frees another.', shout: 'Don’t go!' },
  // Stoplight
  redlight: { name: 'Red Light', text: 'Each tray one arm of the Crossroads is red, and nothing can be placed there. The next one glows yellow.', shout: 'Red light!' },
  traffic: { name: 'Traffic', text: 'Every 2nd tray a car zooms along one road and pushes its squares one step; the last one drops off. Headlights show the road a tray before.', shout: 'Beep beep!' },
  oneway: { name: 'One Way', text: 'Clear only rows and next tray only columns can clear. Clear only columns and only rows can.', shout: 'One way!' },
  toll: { name: 'Toll Booth', text: 'Each tray your first block in the middle costs a coin. With no coins, the middle is closed.', shout: 'Toll, please!' },
  roadblock: { name: 'Roadblock', text: 'Every 4th tray a barrier of 4 stones drops across one arm.', shout: 'Road closed!' },
  rushhour: { name: 'Rush Hour', text: 'At half the goal, two arms are red at once.', shout: 'RUSH HOUR!' },
  gridlock: { name: 'Gridlock', text: 'In the last 30 seconds all four arms are red for a tray: only the middle is open.', shout: 'Gridlock!' },
  // Spark & Splash
  turns: { name: 'Taking Turns', text: 'Each tray is one twin’s turn, and the other twin’s color scores nothing. Spark is red, Splash is blue.', shout: 'My turn!' },
  paintfight: { name: 'Paint Fight', text: 'Every 3rd tray they splash 4 of your squares the other color.', shout: 'Paint fight!' },
  tattle: { name: 'Tattletale', text: 'Use a swap and the other twin tells on you, and takes the turn.', shout: 'I’m telling!' },
  finders: { name: 'Finders Keepers', text: 'Each twin grabs one of your crowns. One works only on Spark’s turns, the other only on Splash’s.', shout: 'Finders keepers!' },
  fort: { name: 'Fort', text: 'Every 4th tray they build a fort of 3 stones where the two halves meet.', shout: 'Fort!' },
  teamup: { name: 'Team-Up', text: 'At half the goal they team up against you: a paint fight every tray.', shout: 'Team-up!' },
  switcheroo: { name: 'Switcheroo', text: 'In the last 30 seconds every square on the board, and every block in your tray, swaps color.', shout: 'Switcheroo!' },
  // Mochi
  knock: { name: 'Knock It Off', text: 'Every 2nd tray he swats one block off your new tray.', shout: '*swat*' },
  catnap: { name: 'Cat Nap', text: 'He naps on a 3 by 3 spot, and nothing can be placed under him. Every 3rd tray he moves; paw prints show where.', shout: 'Zzz…' },
  donttouch: { name: 'Don’t Touch', text: 'Place a block touching him and he swats one of its squares away.', shout: 'Hss!' },
  iffits: { name: 'If I Fits', text: 'He squeezes into one of your booster slots, and that booster can’t be used for 3 trays.', shout: 'If I fits, I sits.' },
  hairballs: { name: 'Hairballs', text: 'Every 3rd tray he coughs up 2 hairballs beside him. They’re hard as stone.', shout: '*hack hack*' },
  zoomies: { name: 'Zoomies', text: 'At half the goal he gets the zoomies: he naps somewhere new and swats a block every tray.', shout: 'ZOOMIES!' },
  stretch: { name: 'Big Stretch', text: 'In the last 30 seconds he stretches across a whole row and a whole column: nothing there can be placed or cleared.', shout: 'Strrrretch…' },
  // Bandit
  spin: { name: 'Spin', text: 'Every 2nd tray he pulls his lever, and the reels land on another boss’s trick for 2 trays.', shout: 'Spin!' },
  paytoplay: { name: 'Pay to Play', text: 'Every swap costs 2 coins. No coins, no swaps.', shout: 'Pay to play!' },
  hotstreak: { name: 'Hot Streak', text: 'Clear lines on 3 trays in a row and he spins again straight away.', shout: 'Hot streak!' },
  cashout: { name: 'Cash Out', text: 'Every 3rd tray he takes 3 of your coins. With none, he takes a swap.', shout: 'Cash out!' },
  leadcoins: { name: 'Lead Coins', text: 'Every 3rd tray 2 lead coins drop in from the top and fall as far as they can. They’re hard as stone.', shout: 'Heads up!' },
  loaded: { name: 'Loaded Reels', text: 'At half the goal every spin lands two tricks at once.', shout: 'Loaded reels!' },
  spintowin: { name: 'Spin to Win', text: 'In the last 30 seconds the reels never stop: a new trick lands after every block you place.', shout: 'Spin to win!' },
};

/** The move of each champion that wakes up at half the goal, and the one for the last 30 seconds. */
export const RAGES = new Set(['longlive', 'doubleshift', 'sugarrush', 'heartache', 'rushhour', 'teamup', 'zoomies', 'loaded']);
export const FINALES = new Set(['allhail', 'topping', 'bigbite', 'dontgo', 'gridlock', 'switcheroo', 'stretch', 'spintowin']);
