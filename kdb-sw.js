/* KinoDivBox 9.0 Stable — Smart Cache, internal maintenance revision. */
'use strict';
const PREFIX='kdb-smart-', SHELL=PREFIX+'shell-900m', POSTERS=PREFIX+'posters-900m', META=PREFIX+'poster-meta-900m';
const ORIGIN=self.location.origin, ROOT=new URL('/',ORIGIN).href;
const IMAGE_LIMIT=100, MAX_TTL=7*86400000, DEFAULT_TTL=86400000;
const KEEP=new Set([SHELL,POSTERS,META]);
const PAGES=new Set(['/','/index.html']);
const POSTER_HOSTS=new Set(['st.kp.yandex.net','image.kinopoisk.ru','image.tmdb.org']);
const OFFLINE=()=>new Response('Нет соединения. Откройте KinoDivBox после восстановления сети.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
function pageURL(url){return url.origin===ORIGIN&&PAGES.has(url.pathname);}
function validPage(r){try{return r.ok&&r.status===200&&pageURL(new URL(r.url||ROOT))&&!new URL(r.url||ROOT).search&&/\btext\/html\b/i.test(r.headers.get('content-type')||'')&&!/\b(?:no-store|private)\b/i.test(r.headers.get('cache-control')||'');}catch(_){return false;}}
function posterURL(u){if(u.protocol!=='https:'||u.username||u.password||/counter|pixel|analytics|advert|favicon/i.test(u.pathname))return false;
  if(u.origin===ORIGIN)return /^\/(?:images|posters|covers)\//i.test(u.pathname);
  if(u.port||!POSTER_HOSTS.has(u.hostname))return false;
  if(u.hostname==='st.kp.yandex.net')return /^\/images\/(?:film_iphone|posters?)\//i.test(u.pathname);
  if(u.hostname==='image.tmdb.org')return /^\/t\/p\//i.test(u.pathname);
  return true;
}
function boundedFetch(req,options,ms){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);return fetch(req,Object.assign({},options,{signal:controller.signal})).finally(()=>clearTimeout(timer));}
async function openCache(name){try{return await caches.open(name);}catch(_){return null;}}
async function cachedRoot(c){try{const r=c&&await c.match(ROOT);return r&&validPage(r)?r:null;}catch(_){return null;}}
let shellQueue=Promise.resolve();
function savePage(c,r){if(!c||!validPage(r))return Promise.resolve();shellQueue=shellQueue.catch(()=>{}).then(()=>c.put(ROOT,r)).catch(()=>{});return shellQueue;}
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await openCache(SHELL);try{const r=await boundedFetch(ROOT,{cache:'reload'},8000);if(validPage(r))await savePage(c,r);}catch(_){}await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const c=await openCache(SHELL);
  // Preserve the last offline page if deployment coincides with a network failure.
  if(c){try{if(!await cachedRoot(c)){const old=await caches.match(ROOT,{cacheName:PREFIX+'shell-869'});if(old&&validPage(old))await savePage(c,old);}}catch(_){} }
  try{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&!KEEP.has(key)){
    // Do not discard the old shell if the new one could not be populated.
    if(key===PREFIX+'shell-869'&&(!c||!await cachedRoot(c)))continue;
    await caches.delete(key);
  }}catch(_){}await self.clients.claim();})()));
async function mainPage(req){const c=await openCache(SHELL);let previous=await cachedRoot(c);
  if(!previous){try{const old=await caches.match(ROOT,{cacheName:PREFIX+'shell-869'});if(old&&validPage(old))previous=old;}catch(_){}}
  try{const r=await boundedFetch(req,{cache:'no-cache'},previous?8000:20000);
    // Explicit HTTP errors and access decisions are not masked by old pages.
    const done=!new URL(req.url).search&&validPage(r)?savePage(c,r.clone()):Promise.resolve();
    return {response:r,done};
  }catch(_){return {response:previous||OFFLINE(),done:Promise.resolve()};}
}
function ttl(r){const cc=r.headers.get('cache-control')||'';
  if(/\b(?:no-store|no-cache|private)\b/i.test(cc)||r.headers.get('vary')==='*')return 0;
  const m=cc.match(/(?:^|,)\s*max-age\s*=\s*"?(\d+)/i), age=Number(r.headers.get('age')||0);
  if(m)return Math.max(0,Math.min(MAX_TTL,Number(m[1])*1000-(Number.isFinite(age)?Math.max(0,age)*1000:0)));
  const expires=Date.parse(r.headers.get('expires')||'');return Number.isFinite(expires)?Math.max(0,Math.min(MAX_TTL,expires-Date.now())):DEFAULT_TTL;
}
function readableImage(r,req){if(!r.ok||r.status!==200||!['basic','cors','default'].includes(r.type)||!/^image\//i.test(r.headers.get('content-type')||''))return false;
  try{return posterURL(new URL(r.url||req.url));}catch(_){return false;}}
let imageQueue=Promise.resolve();
function savePoster(c,m,req,r,life){if(!c||!m||!life)return Promise.resolve();const expires=Date.now()+life;
  imageQueue=imageQueue.catch(()=>{}).then(async()=>{try{await c.put(req,r);await m.put(req.url,new Response(JSON.stringify({expires,mode:req.mode,credentials:req.credentials}),{headers:{'Content-Type':'application/json'}}));
    const keys=await c.keys();for(const k of keys.slice(0,Math.max(0,keys.length-IMAGE_LIMIT))){await c.delete(k);await m.delete(k.url);}
  }catch(_){try{await c.delete(req);await m.delete(req.url);}catch(_){} }});return imageQueue;
}
async function poster(req){const c=await openCache(POSTERS), m=await openCache(META);
  if(c&&m&&!['reload','no-cache','no-store'].includes(req.cache))try{const meta=await m.match(req.url);if(meta){const data=await meta.json();if(data.expires>Date.now()&&data.mode===req.mode&&data.credentials===req.credentials){const hit=await c.match(req);if(hit&&readableImage(hit,req))return {response:hit,done:Promise.resolve()};}}}catch(_){}
  const r=await fetch(req); // Opaque responses cannot be validated; leave them to the normal browser HTTP cache.
  const life=readableImage(r,req)?ttl(r):0;
  let done=Promise.resolve();
  if(life&&req.cache!=='no-store')done=savePoster(c,m,req,r.clone(),life);
  else if(c&&m&&['reload','no-cache'].includes(req.cache)){
    // A revalidation that no longer permits caching must not leave the old entry usable.
    imageQueue=imageQueue.catch(()=>{}).then(async()=>{try{await c.delete(req);await m.delete(req.url);}catch(_){} });done=imageQueue;
  }
  return {response:r,done};
}
function respond(event,work){event.respondWith(work.then(result=>result.response));event.waitUntil(work.then(result=>result.done).catch(()=>{}));}
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(u.origin===ORIGIN&&u.pathname==='/blocked.json'){event.respondWith(fetch(r,{cache:'no-store'}));return;}
  if(r.mode==='navigate'&&r.destination==='document'&&pageURL(u)){respond(event,mainPage(r));return;}
  if(r.destination==='image'&&posterURL(u)&&r.cache!=='no-store'&&r.credentials!=='include'&&!r.headers.has('authorization')&&!r.headers.has('range'))respond(event,poster(r));
});
// Older HTML may send KDB_WARM_POSTERS_869. No network prefetch is needed:
// real image requests populate the cache; opaque responses use the browser cache.
