// Bump on every release, together with APP_VERSION in open-loops.html.
const CACHE = 'open-loops-v33-12';

const NETWORK_FIRST = [
  './continuity.js',
  './continuity.css',
  './clay.css',
  './untangle.css',
  './open-loops.html',
  './open-loops-config.js'
];

const CACHE_FIRST = [
  './assets/untangle-done.webp',
  './assets/untangle-hero.webp',
  './assets/untangle-pull.webp',
  './assets/untangle-tab.webp',
  './assets/untangle-voice.webp',

  './open-loops-manifest.json',
  './assets/inter-latin.woff2',
  './open-loops-icon-192-v4.png',
  './open-loops-icon-512-v4.png',
  './open-loops-nudge-192.png',
  './open-loops-badge-96.png'
];

const ASSETS = [...NETWORK_FIRST, ...CACHE_FIRST];
const PUBLIC_AUDIO = ['why-voice-1.mp3', 'why-voice-2.mp3', 'why-voice-3.mp3', 'why-voice-4.mp3', 'why-voice-5.mp3'].map(name => './' + name);

const EXTERNAL_HOSTS = new Set(['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com']);
// The initial page requests this script before the worker controls the page.
// Keep the same version and integrity check as the app's script tag.
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.103.3/dist/umd/supabase.js';
const SDK_INTEGRITY = 'sha384-hCWGwlkWlatZlBB+xRL7caQ0wei4AIvA80dQT3CEhafaMinAJQdfdb99y48Oai+Q';

async function installAssets() {
  const cache = await caches.open(CACHE);
  // Skip the HTTP cache so updates cannot install an old app shell.
  await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
  const sdk = new Request(SDK_URL, { mode: 'cors', credentials: 'omit', integrity: SDK_INTEGRITY });
  try {
    await cache.add(sdk);
  } catch (_) {
    // A temporary CDN outage should not prevent a shell update. Preserve
    // the prior copy if available. The page also checks its integrity.
    const previous = await caches.match(sdk);
    if (previous) await cache.put(sdk, previous);
  }
  await self.skipWaiting();
}

self.addEventListener('install', event => {
  event.waitUntil(installAssets());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('open-loops-') && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function pathMatches(request, candidates) {
  const url = new URL(request.url);
  return candidates.some(path => url.pathname.endsWith(path.replace('./', '/')));
}

// no-cache: always ask the server whether the file changed (a tiny "not
// modified" reply when it didn't). GitHub Pages lets browsers reuse a copy for
// 10 minutes, which could otherwise show the old version after a release.
function fresh(request) {
  // Some browsers refuse to copy a page load with new options, so a page load
  // is rebuilt from its URL; redirects are handed back to the browser as before.
  return request.mode === 'navigate'
    ? new Request(request.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' })
    : new Request(request, { cache: 'no-cache' });
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const key = new URL(request.url);
  key.search = ''; key.hash = '';
  try {
    const response = await fetch(fresh(request));
    if (response && response.ok && response.type === 'basic') {
      await cache.put(key.href, response.clone());
    }
    return response;
  } catch (_) {
    const cached = await cache.match(key.href);
    return cached || new Response('Offline', { status: 503 });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok && response.type === 'basic') {
    await cache.put(request, response.clone());
  }
  return response;
}

async function externalNetworkFirst(request) {
  const cache = await caches.open(CACHE);
  // This URL is versioned. Only use its cached response when the page
  // requests that same integrity-checked dependency.
  if (request.url === SDK_URL && request.integrity === SDK_INTEGRITY) {
    const sdk = await cache.match(request);
    if (sdk) return sdk;
  }
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (_) {
    return await cache.match(request) || new Response('Offline', { status: 503 });
  }
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') {
    event.respondWith(fetch(event.request));
    return;
  }

  const url = new URL(event.request.url);

  // Only explicitly public static assets may use Cache Storage.
  if (event.request.headers.has('authorization') || event.request.headers.has('apikey') || url.hostname === 'supabase.co' || url.hostname.endsWith('.supabase.co')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }
  if (EXTERNAL_HOSTS.has(url.hostname) && url.protocol === 'https:') {
    event.respondWith(externalNetworkFirst(event.request));
    return;
  }

  if (url.origin === location.origin && pathMatches(event.request, NETWORK_FIRST)) {
    event.respondWith(networkFirst(event.request));
    return;
  }

  if (url.origin === location.origin && pathMatches(event.request, [...CACHE_FIRST, ...PUBLIC_AUDIO])) {
    event.respondWith(cacheFirst(event.request).catch(() => new Response('Offline', { status: 503 })));
    return;
  }
  event.respondWith(fetch(event.request));
});

// ── NUDGES (web push) ──
// The Supabase "push" function sends a nudge when a parked loop wakes up, and
// a check-in at the time you picked. The payload is JSON:
// { title, body, url, tag, renotify?, actions?, token?, actionUrl? }.
const ICON = './open-loops-nudge-192.png';
const BADGE = './open-loops-badge-96.png';

// The app is open and in front of you: it says it there instead of buzzing
// the phone. A test always shows as a real notification.
//
// Safari and iPhone require every push to show a notification, and revoke
// the subscription after a few that don't. There, the notification always
// shows (quietly, and briefly, when the app is already in front of you).
const SW_UA = self.navigator.userAgent || '';
const MUST_SHOW = /iPhone|iPad|iPod/.test(SW_UA) || (/AppleWebKit/.test(SW_UA) && !/Chrome|Chromium|Edg|OPR|Android/.test(SW_UA));
async function appWindows() {
  const app = new URL('./open-loops.html', self.registration.scope);
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return wins.filter(w => {
    const url = new URL(w.url);
    return url.origin === app.origin && url.pathname === app.pathname;
  });
}
async function focusedWindow() {
  const wins = await appWindows();
  return wins.find(w => w.focused && w.visibilityState === 'visible') || null;
}

self.addEventListener('push', event => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; }
  catch (_) { msg = { body: event.data ? event.data.text() : '' }; }
  const title = msg.title || 'Open Loops';
  const url = new URL(msg.url || './open-loops.html', self.registration.scope).href;
  const options = {
    body: msg.body || '',
    icon: ICON,
    badge: BADGE,
    tag: msg.tag || 'open-loops-nudge',
    // A new wake-up rings again even if an older one is still showing.
    renotify: !!msg.renotify,
    data: { url, token: msg.token || null, actionUrl: msg.actionUrl || null }
  };
  // Done / Tomorrow need a signed token; without one, a tap just opens the app.
  if (msg.token && Array.isArray(msg.actions)) options.actions = msg.actions.slice(0, 2);
  event.waitUntil((async () => {
    const win = msg.tag === 'open-loops-test' ? null : await focusedWindow();
    if (win) win.postMessage({ type: 'nudge', title, body: options.body, url });
    if (win && !MUST_SHOW) return;
    if (!win) { await self.registration.showNotification(title, options); return; }
    // In front of you on Safari: show it (required), then tidy it away.
    await self.registration.showNotification(title, { ...options, silent: true, renotify: false });
    await new Promise(resolve => setTimeout(resolve, 3000));
    const shown = await self.registration.getNotifications({ tag: options.tag });
    shown.forEach(n => n.close());
  })());
});

async function openApp(url) {
  const target = new URL(url || './open-loops.html', self.registration.scope).href;
  const wins = await appWindows();
  for (const w of wins) {
    if ('focus' in w) {
      await w.focus();
      w.postMessage({ type: 'open', url: target });
      return;
    }
  }
  if (self.clients.openWindow) await self.clients.openWindow(target);
}

self.addEventListener('notificationclick', event => {
  const n = event.notification;
  const d = n.data || {};
  n.close();
  if ((event.action === 'done' || event.action === 'tomorrow') && d.token && d.actionUrl) {
    event.waitUntil((async () => {
      let ok = false;
      try {
        const r = await fetch(d.actionUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ job: 'action', token: d.token, action: event.action })
        });
        ok = r.ok && !!(await r.json().catch(() => ({}))).ok;
      } catch (_) {}
      if (!ok) { await openApp(d.url); return; }   // couldn't do it from here: open the app instead
      const wins = await appWindows();
      wins.forEach(w => w.postMessage({ type: 'loops-changed' }));
      const text = event.action === 'done' ? 'Closed. One thing out of your head.' : 'Back tomorrow at 9:00.';
      await self.registration.showNotification(text, { icon: ICON, badge: BADGE, tag: 'open-loops-done', silent: true });
      await new Promise(resolve => setTimeout(resolve, 4000));
      const shown = await self.registration.getNotifications({ tag: 'open-loops-done' });
      shown.forEach(x => x.close());
    })());
    return;
  }
  event.waitUntil(openApp(d.url));
});

// The browser rotated this phone's subscription: get a new one. An open app
// saves it to Supabase now; otherwise it does the next time it opens.
self.addEventListener('pushsubscriptionchange', event => {
  const options = event.oldSubscription && event.oldSubscription.options;
  event.waitUntil((async () => {
    if (options && options.applicationServerKey) {
      await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: options.applicationServerKey }).catch(() => {});
    }
    const wins = await appWindows();
    wins.forEach(w => w.postMessage({ type: 'push-renewed' }));
  })());
});
