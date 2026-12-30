/* 늘성경 service worker — 오프라인 실행 */
const SHELL = 'neul-lite-shell-v2';
const DATA = 'neul-data-v2';
const FONTS = 'neul-fonts-v1';
const AIDATA = 'neul-aidata-v2';
const SHELL_FILES = ['./bible.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('neul-lite-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 내용이 맞을 때만 저장한다(와이파이 로그인 화면 등이 200으로 와도 덮어쓰지 않게)
const isApp  = async r => r.ok && (await r.clone().text()).includes('BIBLE_DATA_B64');
const isJson = async r => { if(!r.ok) return false; try{ await r.clone().json(); return true; }catch(e){ return false; } };
const notHtml = async r => (r.ok || r.type === 'opaque') && !(r.headers.get('Content-Type') || '').includes('text/html');

async function cacheFirst(name, req, valid){
  const c = await caches.open(name);
  const hit = await c.match(req);
  if(hit) return hit;
  const r = await fetch(req);
  if(valid && await valid(r)) c.put(req, r.clone()).catch(() => {});
  return r;
}
// 인터넷이 되면 새 것, 안 되거나 느리거나 내용이 틀리면 보관본
async function networkFirst(name, req, key, ms, valid){
  const c = await caches.open(name);
  const net = fetch(req, {cache:'no-cache'}).then(async r => {
    const good = await valid(r);
    if(good) c.put(key, r.clone()).catch(() => {});
    return { r, good };
  });
  net.catch(() => {});
  try{
    const x = await Promise.race([net, new Promise((_, no) => setTimeout(no, ms))]);
    return x.good ? x.r : ((await c.match(key)) || x.r);
  }catch(e){
    return (await c.match(key)) || (await net).r;
  }
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    e.respondWith(cacheFirst(FONTS, req, notHtml)); return;
  }
  if(url.origin !== location.origin) return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if(path === 'bible.html' || path === '') e.respondWith(networkFirst(SHELL, req, './bible.html', 4000, isApp));
  else if(path.startsWith('data/')) e.respondWith(cacheFirst(DATA, req));   // data/ 저장은 앱이 검사한 뒤 직접 한다
  else if(url.pathname.includes('/ai-data/')) e.respondWith(networkFirst(AIDATA, req, req.url, 8000, isJson));
  else if(path.startsWith('icons/') || path === 'manifest.webmanifest') e.respondWith(cacheFirst(SHELL, req, notHtml));
});
