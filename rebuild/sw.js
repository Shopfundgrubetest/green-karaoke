"use strict";
const CACHE="green-karaoke-rebuild-v10";
const CORE=["./","./index.html","./style.css","./app.js","./manifest.webmanifest"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("green-karaoke-rebuild-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const u=new URL(event.request.url);
 if(u.origin!==location.origin||event.request.method!=="GET")return;
 const isAppShell=/\/(?:index\.html|app\.js|style\.css|manifest\.webmanifest)$/.test(u.pathname)||u.pathname.endsWith("/green-karaoke/");
 if(isAppShell){
  event.respondWith(fetch(event.request,{cache:"no-store"}).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy))}
   return response;
  }).catch(()=>caches.match(event.request).then(hit=>hit||caches.match("./index.html"))));
  return;
 }
 event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).then(response=>{
  if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy))}
  return response;
 })));
});
