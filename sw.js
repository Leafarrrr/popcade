// Keeps the whole game on the phone so it works with no connection.
//
// When any file changes, change VERSION too. The new files are then downloaded in the
// background, and the game offers a restart once all of them have arrived.
const VERSION = '2.4.1';
const CACHE = `popcade-${VERSION}`;

// The painted pictures the game shows, by folder in img/. A picture the game shows must be named
// here too. The board and the blocks are drawn in code, so img/blocks is not shown and not listed.
const PICTURES = {
  boosters: 'copycat doubleup empty filler fresh hammer paint patch spare wand',
  bosses: 'bigshot blockhead dizzy double frame giant judge king leaky peekaboo pooper slimeball snatcher speedy sticky thief',
  icons: 'bolt coin copy dice feather gear sound trophy vibrate',
  mascot: 'over settings win',
  packs: 'blocks boosters effects patterns',
  powers: 'allup belt coupons extratray heavy keeper payday shelf swapper turbo window',
  scenery: 'flag island1 island2 island3',
  tiles: 'alarm backpack balloon beanstalk berrypop boomerang bubblewrap camera cat champ cherrypop claw coaster comic detector disco glowstick grapepop jackbox kaleido lemonpop limepop lunchbox magnet marbles megaphone parachute piggy pinata pinball pinwheel popcorn record recycler robot rocket roller scoops soda sparkler spinner straw tipjar train trampoline trophy wagon wrecker yoyo',
};

const FILES = [
  ...Object.entries(PICTURES).flatMap(([folder, names]) => names.split(' ').map((name) => `img/${folder}/${name}.webp`)),
  './',
  'manifest.webmanifest',
  'css/style.css',
  'css/screens.css',
  'fonts/popcade.ttf',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/art.js',
  'js/content.js',
  'js/engine.js',
  'js/fx.js',
  'js/icons.js',
  'js/looks.js',
  'js/main.js',
  'js/maps.js',
  'js/play.js',
  'js/rng.js',
  'js/screens.js',
  'js/shapes.js',
  'js/shop.js',
  'js/sound.js',
  'js/stickers.js',
  'js/store.js',
  'js/title.js',
  'js/ui.js',
];

self.addEventListener('install', (event) => {
  // Skip the browser's own cache, or an update could store yesterday's files.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('popcade-') && name !== CACHE).map((name) => caches.delete(name)));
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
    const cache = await caches.open(CACHE);
    const page = request.mode === 'navigate';
    const hit = await cache.match(page ? './' : request, { ignoreSearch: true });
    return hit || fetch(request);
  })());
});
