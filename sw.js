// Offline support.
//
// Code (the page, scripts, styles, manifest) is network-first: with a connection you always get
// the latest version, all from the same deploy, so the scripts can never mix versions. Art
// and icons are cache-first, since they rarely change. Code is fetched with `cache: 'no-cache'`,
// so the browser checks with GitHub Pages instead of reusing its own 10-minute copy. Without
// that, a new script could be cached next to an old one.
// Code updates don't need a VERSION bump. When art changes, give the new picture a new file name
// (the old one can sit in caches on phones), and bump VERSION to throw away the old cached art.
// Art is fetched with `cache: 'no-cache'` too when it goes into the cache, so the browser's own
// 10-minute copy of an older picture can't end up in a new cache.

const VERSION = 'v3';
const CACHE = `just-random-games-${VERSION}`;
// The home page and all the games' code. Each game sends its own art list when it's first opened.
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'favicon.svg',
  'css/players.css',
  'css/base.css',
  'assets/site.css?v=6',
  'js/home.js',
  'js/shared/match.js',
  'js/shared/store.js',
  'js/shared/ui.js',
  'js/shared/icons.js',
  'js/shared/effects.js',
  'snackpicker/',
  'snackpicker/index.html',
  'snackpicker/game.css',
  'snackpicker/js/app.js',
  'snackpicker/js/game.js',
  'snackpicker/js/snacks.js',
  'snackpicker/js/layout.js',
  'snackpicker/js/tutorial.js',
  'poisondrink/',
  'poisondrink/index.html',
  'poisondrink/game.css',
  'poisondrink/js/app.js',
  'poisondrink/js/game.js',
  'poisondrink/js/drinks.js',
  'poisondrink/js/layout.js',
  'poisondrink/js/shuffle.js',
  'poisondrink/js/tutorial.js',
  'mealsurvivor/',
  'mealsurvivor/index.html',
  'mealsurvivor/game.css',
  'mealsurvivor/js/app.js',
  'mealsurvivor/js/game.js',
  'mealsurvivor/js/items.js',
  'mealsurvivor/js/tutorial.js',
  'feedluncher/',
  'feedluncher/index.html',
  'feedluncher/game.css',
  'feedluncher/js/app.js',
  'feedluncher/js/game.js',
  'feedluncher/js/lunches.js',
  'feedluncher/js/sphere.js',
  'feedluncher/js/tutorial.js',
  'wordsprayer/',
  'wordsprayer/index.html',
  'wordsprayer/game.css',
  'wordsprayer/js/app.js',
  'wordsprayer/js/game.js',
  'wordsprayer/js/monster.js',
  'wordsprayer/js/sayings.js',
  'wordsprayer/js/tutorial.js',
  'wordsprayer/art/orange-monster.webp',
  'assets/word-sprayer/drop.svg',
  'assets/word-sprayer/tube-full.svg',
  'assets/word-sprayer/tube-low.svg',
  'assets/feed-luncher/sphere.svg',
  'snackpicker/art/crackers/cheese-square.webp',
  'snackpicker/art/fruit/watermelon.webp',
  'mealsurvivor/art/items/burger.webp',
  'mealsurvivor/art/items/cat.webp',
  'mealsurvivor/art/items/dog.webp',
  'mealsurvivor/art/items/pizza-stuffed-crust.webp',
  'mealsurvivor/art/items/taco-crunchy.webp',
  'assets/poison-drink/lime-poison.webp',
  'assets/poison-drink/pineapple.webp',
  'poisondrink/art/flamingo-smug.webp',
  'poisondrink/art/sea-monster.webp',
  'assets/snack-picker/cheddar.webp',
  'assets/snack-picker/pretzel-twist.webp',
  'assets/snack-picker/strawberry.webp',
  'assets/snack-picker/swirl-lollipop.webp',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

const fresh = (url) => new Request(url, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.map(fresh))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page sends the list of art to cache, so the whole game works offline.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'precache' || !Array.isArray(event.data.urls)) return;
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      for (const url of event.data.urls) {
        if (!(await cache.match(url))) await cache.add(fresh(url)).catch(() => {});
      }
    }),
  );
});

const isCode = (request, url) =>
  request.mode === 'navigate' || /\.(html|js|css|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request, { cache: 'no-cache' });
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    return (await cache.match(request, { ignoreSearch: true })) ?? Response.error();
  }
}

// Art and icons: from the cache once they're in it. The first fetch checks with the server.
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const res = await fetch(request, { cache: 'no-cache' });
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(isCode(request, url) ? networkFirst(request) : cacheFirst(request));
});
