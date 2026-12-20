/* Kalorienzähler – App ohne Internet öffnen. Online kommt immer die neueste Seite; gespeichert wird sie erst,
   wenn auch alle ihre Skripte (mit ?v=…) da sind, damit offline nie Altes und Neues gemischt läuft.
   Deshalb bei jeder Änderung an einem Skript die Zahl hinter ?v= in index.html erhöhen. sw.js selbst muss dafür nicht geändert werden.
   Eigene Einträge liegen nicht hier, sondern im localStorage; fremde Adressen (Open Food Facts) fasst dieses Skript nicht an. */
'use strict';
const LAGER = 'kalorien-app', START = new URL('./', self.registration.scope).href;
const BEIWERK = ['manifest.json', 'icon-180.png', 'icon-192.png'];
const WARTEN = 3000;

const url = p => new URL(p, START).href;
const echt = t => t.includes('<title>Kalorienz') && t.includes('daten.js');      /* keine Anmeldeseite eines WLANs speichern */

async function frisch(u, signal) {
  const r = await fetch(u, { cache: 'no-cache', credentials: 'same-origin', signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}

/* neue Seite übernehmen: erst ihre Skripte, dann die Seite, dann Altes weg */
let laeuft = Promise.resolve();
function uebernehmen(text) {
  return laeuft = laeuft.catch(() => {}).then(async () => {
    const lager = await caches.open(LAGER);
    const skripte = [...text.matchAll(/<script src="([^"]+)"/g)].map(m => url(m[1]));
    if (!echt(text) || !skripte.length) return;
    await Promise.all(skripte.map(async s => { if (!await lager.match(s)) await lager.put(s, await frisch(s)); }));
    await lager.put(START, new Response(text, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    await Promise.all(BEIWERK.map(async b => { try { if (!await lager.match(url(b))) await lager.put(url(b), await frisch(url(b))); } catch (e) { /* nur Symbole */ } }));
    const behalten = new Set([START, ...skripte, ...BEIWERK.map(url)]);
    for (const k of await lager.keys()) if (!behalten.has(k.url)) await lager.delete(k);
  });
}

async function seite(ev) {
  const lager = await caches.open(LAGER), alt = await lager.match(START);
  const ac = new AbortController(), uhr = alt && setTimeout(() => ac.abort(), WARTEN);      /* schlechtes Netz: nicht ewig warten */
  try {
    const r = await frisch(START, ac.signal), text = await r.text();
    if (!echt(text)) throw new Error('fremde Seite');
    ev.waitUntil(uebernehmen(text).catch(() => {}));
    return new Response(text, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  } catch (e) {
    return alt || fetch(ev.request);
  } finally { clearTimeout(uhr); }
}

self.addEventListener('install', ev => {
  ev.waitUntil(frisch(START).then(r => r.text()).then(uebernehmen));
  self.skipWaiting();
});
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));
self.addEventListener('fetch', ev => {
  const r = ev.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || !r.url.startsWith(START)) return;
  if (r.mode === 'navigate') {
    if (u.pathname === new URL(START).pathname || u.pathname.endsWith('/index.html')) ev.respondWith(seite(ev));
    return;
  }
  ev.respondWith(caches.open(LAGER).then(l => l.match(r)).then(x => x || fetch(r)));
});
