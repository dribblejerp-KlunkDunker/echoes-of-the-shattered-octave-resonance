// ============================================================
//  sw.js — the offline shell for Resonance.
//
//  After the first load the whole chronicle (the page, its styles,
//  the painted code, the fonts and the portraits) is kept in the
//  browser cache, so a phone can open it again with no network.
//  Saves live in localStorage, not here; they survive too.
//
//  Bump VERSION when the files change so the new shell installs.
//  The old cache is deleted on activation. A waiting worker does
//  not take over a page mid-chronicle: the next opening does.
// ============================================================
'use strict';

const VERSION = 'resonance-shell-v3';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon.svg',
  'css/fonts.css',
  'css/resonance.css',
  'css/resonance-battle.css',
  'js/net19.js',
  'js/vendor/peerjs.min.js',
  'js/resonance/content.js',
  'js/resonance/paint.js',
  'js/resonance/sprites.js',
  'js/resonance/world2d.js',
  'js/resonance/engine2d.js',
  'js/resonance/game2d.js',
  'js/resonance/net.js',
  'js/resonance/ui2d.js',
  'js/resonance/main2d.js',
  'fonts/UnifrakturMaguntia.woff2',
  'fonts/alegreya-latin-400-italic.woff2',
  'fonts/alegreya-latin-400-normal.woff2',
  'fonts/alegreya-latin-500-italic.woff2',
  'fonts/alegreya-latin-500-normal.woff2',
  'fonts/alegreya-latin-700-italic.woff2',
  'fonts/alegreya-latin-700-normal.woff2',
  'fonts/alegreya-sc-latin-500-normal.woff2',
  'fonts/alegreya-sc-latin-700-normal.woff2',
  'fonts/cinzel-latin-500-normal.woff2',
  'fonts/cinzel-latin-700-normal.woff2',
  'img/p_aegis.jpg',
  'img/p_aldric.jpg',
  'img/p_bettany.jpg',
  'img/p_flambeau.jpg',
  'img/p_halder.jpg',
  'img/p_harrow.jpg',
  'img/p_herald.jpg',
  'img/p_hetty.jpg',
  'img/p_hob.jpg',
  'img/p_kaelen.jpg',
  'img/p_lyra.jpg',
  'img/p_mags.jpg',
  'img/p_nell.jpg',
  'img/p_orla.jpg',
  'img/p_own_ada.jpg',
  'img/p_own_agnes.jpg',
  'img/p_own_ambrose.jpg',
  'img/p_own_brenna.jpg',
  'img/p_own_dunna.jpg',
  'img/p_own_garrow.jpg',
  'img/p_own_marrable.jpg',
  'img/p_own_marrit.jpg',
  'img/p_own_nessa.jpg',
  'img/p_own_orrin.jpg',
  'img/p_own_perpetua.jpg',
  'img/p_own_sim.jpg',
  'img/p_own_tallyman.jpg',
  'img/p_own_watch132.jpg',
  'img/p_pim.jpg',
  'img/p_proctor.jpg',
  'img/p_quist.jpg',
  'img/p_rooke.jpg',
  'img/p_sable.jpg',
  'img/p_tam.jpg',
  'img/p_tobiah.jpg',
  'img/p_tongueless.jpg',
  'img/p_townsman.jpg',
  'img/p_townswoman.jpg',
  'img/p_vane.jpg',
  'img/p_vosk.jpg',
  'img/p_wren.jpg',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION).then(cache => cache.addAll(SHELL)).catch(() => { /* first load can finish without the shell */ })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
      .catch(() => { /* no caches to clear */ })
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== location.origin) return;

  // A page load asks the network first, so a new build shows up when there
  // is one, and falls back to the saved page when the phone is offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then(cache => cache.put('index.html', copy)).catch(() => { /* full disk */ });
          }
          return response;
        })
        .catch(() => caches.match('index.html', { ignoreSearch: true }).then(hit => hit || caches.match('./')))
    );
    return;
  }

  // Everything else is cache-first; anything new that loads online is kept
  // for the next offline opening. Version suffixes (?v=) are ignored when
  // matching, so the precache still serves after a version bump.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(VERSION).then(cache => cache.put(request, copy)).catch(() => { /* full disk */ });
        }
        return response;
      });
    })
  );
});
