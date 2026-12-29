'use strict';
// Offline support. Every game file is precached on install. Requests are
// served network-first (so online play always runs one consistent, current
// version of the shared-state scripts) and fall back to the cache when the
// network fails or stalls. tests/offline.cjs checks this list against dist/.
const CACHE='beluga-v111-4';
const CORE=[
 './','index.html','manifest.webmanifest','tide.css','instruments.css','quest.css','tunnels.css','currents.css','shield.css','ocean-ui.css',
 'fonts/cormorant-garamond-latin-400-normal.woff2','fonts/cormorant-garamond-latin-500-normal.woff2','fonts/cormorant-garamond-latin-600-normal.woff2',
 'fonts/cormorant-garamond-latin-700-normal.woff2','fonts/cormorant-garamond-latin-400-italic.woff2','fonts/cormorant-garamond-latin-600-italic.woff2','fonts/OFL.txt',
 'abyss.js','choir.js','mote.js','fluke.svg','icon-192.png','icon-512.png','icon-maskable-192.png','icon-maskable-512.png','cover.webp','mote.webp','ferry-horizon.webp',
 'assets/sola.glb','assets/sola-low.glb',
 'src/actors.js','src/textures.js','assets/textures/seabed_sand_alb.webp','assets/textures/seabed_sand_nrm.webp','assets/textures/wet_basalt_alb.webp','assets/textures/wet_basalt_nrm.webp','assets/textures/coral_limestone_alb.webp','assets/textures/coral_limestone_nrm.webp','assets/textures/ship_hull_wood_alb.webp','assets/textures/ship_hull_wood_nrm.webp','assets/textures/rusted_iron_alb.webp','assets/textures/rusted_iron_nrm.webp','assets/textures/caustics_alb.webp','src/assets.mjs','src/audio.js','src/sfx-dsp.js','src/sfx.js','src/sfx-sola.js','src/sfx-combat.js','src/sfx-enemies.js','src/sfx-world.js','src/sfx-world-tick.js','src/campaign.js','src/combat.js','src/companion.js',
 'src/controls.js','src/crossing.js','src/engine.js','src/fauna.js','src/biomes.js','src/biomefauna.js','src/foundry.js','src/glyphs.js','src/growth.js',
 'src/input.js','src/legacy.js','src/music.js','src/score.js','src/loop.js','src/persistence.js','src/presentation.js','src/feel.js','src/hud.js','src/shield.js','src/echo.js','src/renderer.js',
 'src/volley.js','src/gore.js','src/rig.js','src/scenery.js','src/session.js','src/tactics.js','src/trial.js','src/ui.js',
 'src/surface.js','src/tutorial.js','src/quest.js','src/story.js','src/giants.js','src/tunnels.js','src/hazards.js','src/vessels.js','src/travel.js','src/ocean.js','src/water-effects.js','src/currents.js','src/cover.js','src/shoals.js','src/lights.js','src/water.js','src/weapons.js','src/suits.js','src/suitgear.js','src/heat.js','src/guardians.js','src/world.js',
 'src/setpieces.js','src/setpieces-s1.js','src/setpieces-s2.js','src/setpieces-s3.js','src/setpieces-s4.js','src/setpieces-s5.js',
 'src/vfx.js','src/cheat.js'
];
const scope=new URL(self.registration.scope);
const known=new Set(CORE.map(path=>new URL(path,scope).href));
const NETWORK_TIMEOUT=5000;

self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE)
  .then(cache=>cache.addAll(CORE.map(path=>new Request(path,{cache:'reload'}))))
  .then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys()
  .then(keys=>Promise.all(keys.filter(key=>key.startsWith('beluga-')&&key!==CACHE).map(key=>caches.delete(key))))
  .then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 // Navigations (including ?seed= links) are keyed to the cached index page.
 const key=request.mode==='navigate'?new URL('index.html',scope).href:url.origin+url.pathname;
 if(url.origin!==scope.origin||!known.has(key))return;
 event.respondWith(networkFirst(request,key));
});

async function networkFirst(request,key){
 const cache=await caches.open(CACHE);
 // The timeout only guards the wait for the response headers. AbortSignal.timeout() would keep running while the body streams and
 // abort a large model or texture that is still downloading on a slow connection.
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),NETWORK_TIMEOUT);
 try{
  const response=await fetch(request,{signal:abort.signal,cache:'no-cache'});
  clearTimeout(timer);
  if(response.status>=500){
   const cached=await cache.match(key);
   if(cached)return cached; // a failing server must not hide a good offline copy
  }
  if(response.ok&&response.status===200)cache.put(key,response.clone()).catch(()=>{});
  return response;
 }catch(error){
  clearTimeout(timer);
  const cached=await cache.match(key);
  if(cached)return cached;
  throw error;
 }
}
