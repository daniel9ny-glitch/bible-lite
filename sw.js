/* 늘성경 service worker — 오프라인 실행 */
const SHELL = 'neul-lite-shell-v1';
const DATA = 'neul-data-v1';
const FONTS = 'neul-fonts-v1';
const AIDATA = 'neul-aidata-v1';
const SHELL_FILES = ['./bible.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('neul-lite-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function cacheFirst(name, req){
  const c = await caches.open(name);
  const hit = await c.match(req);
  if(hit) return hit;
  const r = await fetch(req);
  if(r.ok || r.type === 'opaque') c.put(req, r.clone()).catch(() => {});
  return r;
}
// 인터넷이 되면 새 것, 안 되거나 느리면 보관본
async function networkFirst(name, req, key, ms){
  const c = await caches.open(name);
  const net = fetch(req, {cache:'no-cache'}).then(r => { if(r.ok) c.put(key, r.clone()).catch(() => {}); return r; });
  net.catch(() => {});
  try{
    const r = await Promise.race([net, new Promise((_, no) => setTimeout(no, ms))]);
    if(r.ok) return r;
    return (await c.match(key)) || r;
  }catch(e){
    return (await c.match(key)) || net;
  }
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    e.respondWith(cacheFirst(FONTS, req)); return;
  }
  if(url.origin !== location.origin) return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if(path === 'bible.html' || path === '') e.respondWith(networkFirst(SHELL, req, './bible.html', 4000));
  else if(path.startsWith('data/')) e.respondWith(cacheFirst(DATA, req));
  else if(url.pathname.includes('/ai-data/')) e.respondWith(networkFirst(AIDATA, req, req.url, 8000));
  else if(path.startsWith('icons/') || path === 'manifest.webmanifest') e.respondWith(cacheFirst(SHELL, req));
});
