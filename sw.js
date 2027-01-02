// Keeps the whole game on the phone so it works with no connection.
//
// When any file changes, change VERSION too. The new files are then downloaded in the
// background, and the game offers a restart once all of them have arrived.
const VERSION = '3.7.0';
const CACHE = `popcade-${VERSION}`;

// The songs, in music/. They are big, so they are not part of an update: each one is downloaded once, when it is
// needed (js/music.js), and kept from then on. A song that changes needs a new name.
const SONGS = 'popcade-songs';
const MUSIC = '3-am-arcade built-like-a-tower candy-cane-arcade donut-dash red-light-rush red-vs sticky-tango the-cheaters-jackpot the-kings-last-stand the-machine-wakes-up zoomies-naptime';

// The painted pictures the game shows, by folder in img/. A picture the game shows must be named
// here too. The board and the blocks are drawn in code, so img/blocks is not shown and not listed.
const PICTURES = {
  boosters: 'copycat doubleup empty eraser filler fresh hammer paint patch spare wand blackhole coinflip devil dynamite gravity jackpot midas monster overtime sacrifice shrink',
  bosses: 'bandit banditdazed bigshot blockhead dizzy double frame giant judge king kingdazed leaky lock mochi mochidazed mouse mousedazed peekaboo pooper rivet rivetdazed slimeball snatcher speedy sticky stoplight stoplightdazed sweetheart sweetheartdazed taxman thief twins twinsdazed',
  // What the champions use on the board: guards, a cat asleep, their paws… (js/marks.js, js/tricks.js). And the Trash Monster's parts (js/gear.js).
  props: 'ball boots car chute cone door guard heart hook light march monstercan monsterfront monsterlid mouse nap paw reel splatblue splatred stretch swipe valentine',
  icons: 'backpack blocksup bolt book broom checklist coin cog combo copy crown daily dice feather finish gear knock levelup lines map medal mystery shake sound sparkles stargold starsilver stopwatch target trophy vibrate x2',
  mascot: 'over settings win',
  packs: ['patterns', 'boosters', 'tiles', 'chaos'].flatMap((kind) => [kind, `${kind}-chunk`, `${kind}-cluster`]).join(' '),
  powers: 'allup belt coupons extratray heavy keeper payday shelf swapper turbo window',
  scenery: 'flag hands-1 hands-2 hands-3 hands-4 hands-5 island1 island2 island3 note1 note2 tornpage',
  titles: '0 1 2 3 4 5 6 7 8 9 bossbattle combo complete logo perfect record runover settings shop stage sweep youwin',
  tiles: 'trampoline jumprope bubblewrap jackbox rocket slinky megaphone soda scoops trophy kaleido volcano pickaxe anvil glove piledriver steamroller gong sardines parachute tightrope cooker record safetynet cherrypop roller easel chameleon licorice colorbomb yoyo pins spinner shuffler lunchbox crystalball duck tipjar egg teddy socks buzzer gluepot slimejar shoes lootbag bulldozer blindfold top shades pictureframe yolk wateringcan giantsack tophat gavel popper claw skeletonkey scepter thermos sugarbowl locket trafficlight paintballoon cardboardbox loadeddice whiteglove playertwo wrecker domino avalanche jellymold marbles slingshot bowling mousetrap stainedglass checkerboard disco boomerang bracelet magichat tweezers',
};

const FILES = [
  ...Object.entries(PICTURES).flatMap(([folder, names]) => names.split(' ').map((name) => `img/${folder}/${name}.webp`)),
  './',
  'manifest.webmanifest',
  'css/style.css',
  'css/play.css',
  'css/shop.css',
  'css/screens.css',
  'fonts/popcade.ttf',
  'fonts/LilitaOne-Regular.ttf',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/arena.js',
  'js/art.js',
  'js/bosses.js',
  'js/builds.js',
  'js/card.js',
  'js/cards.js',
  'js/content.js',
  'js/crowns.js',
  'js/demo.js',
  'js/feats.js',
  'js/finals.js',
  'js/foes.js',
  'js/fx.js',
  'js/gear.js',
  'js/goods.js',
  'js/ground.js',
  'js/hand.js',
  'js/help.js',
  'js/helps.js',
  'js/hints.js',
  'js/icons.js',
  'js/kits.js',
  'js/lesson.js',
  'js/letters.js',
  'js/look.js',
  'js/looks.js',
  'js/main.js',
  'js/maps.js',
  'js/market.js',
  'js/marks.js',
  'js/minis.js',
  'js/music.js',
  'js/pairs.js',
  'js/play.js',
  'js/rng.js',
  'js/rules.js',
  'js/screens.js',
  'js/secret.js',
  'js/sets.js',
  'js/shapes.js',
  'js/shop.js',
  'js/sound.js',
  'js/stickers.js',
  'js/store.js',
  'js/story.js',
  'js/title.js',
  'js/tricks.js',
  'js/ui.js',
  'js/unlocks.js',
];

self.addEventListener('install', (event) => {
  // Skip the browser's own cache, or an update could store yesterday's files.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('popcade-') && name !== CACHE && name !== SONGS).map((name) => caches.delete(name)));
    // Songs the game no longer has.
    const songs = await caches.open(SONGS);
    const has = MUSIC.split(' ').map((name) => `/music/${name}.mp3`);
    for (const song of await songs.keys()) if (!has.some((file) => song.url.endsWith(file))) await songs.delete(song);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    if (url.pathname.includes('/music/')) {
      const songs = await caches.open(SONGS);
      const kept = await songs.match(request, { ignoreSearch: true });
      if (kept) return kept;
      const song = await fetch(request);
      if (song.status === 200) event.waitUntil(songs.put(request, song.clone()).catch(() => {})); // no room for it: it is fetched again next time
      return song;
    }
    const cache = await caches.open(CACHE);
    const page = request.mode === 'navigate';
    const hit = await cache.match(page ? './' : request, { ignoreSearch: true });
    return hit || fetch(request);
  })());
});
