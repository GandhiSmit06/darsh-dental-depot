import { version } from "@/lib/mobile-version.generated";
// Only public installation artwork
// and the recovery document are eligible for Cache Storage.
export const dynamic = "force-static";
export function GET() {
  return new Response(
    String.raw`
const VERSION="${version}", PREFIX="ddd-install-", CACHE=PREFIX+VERSION
const OFFLINE="/mobile/offline.html"
const assets=[OFFLINE,"/mobile/maskable.png","/mobile/apple.png"]
const windowsInApp=new Set()
addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE)
 await cache.addAll(assets.map(path=>new Request(path,{cache:"reload"})))
 // No code or page content is served from this cache. Clients are never reloaded.
 await self.skipWaiting()
})()))
addEventListener('activate',event=>event.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))
 await self.clients.claim()
})()))
addEventListener("message",event=>{
 if(event.data==="app"&&event.source){
 windowsInApp.add(event.source.id)
 event.source.postMessage({version:VERSION})
 event.waitUntil(self.clients.matchAll().then(cs=>{for(const id of windowsInApp)if(!cs.some(c=>c.id===id))windowsInApp.delete(id)}))
 }
})
addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=="GET"||url.origin!==location.origin)return
 const app=windowsInApp.has(event.clientId)||windowsInApp.has(event.replacesClientId)||url.searchParams.get('app')==='1'
 if(!app)return
 if(req.mode==='navigate'&&!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/auth/')){
 event.respondWith(fetch(req,{cache:'no-store'}).catch(async()=>{
 const cached=await caches.match(OFFLINE,{cacheName:CACHE})
 // Cloudflare canonicalizes .html URLs. A redirected response cannot satisfy a navigation.
 if(cached?.ok)return new Response(cached.body,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})
 return new Response('Darsh Dental Depot is offline. Reconnect and reopen the app.',{headers:{'Content-Type':'text/plain'}})
 }))
 }else if(!url.search&&assets.includes(url.pathname)){
 event.respondWith(caches.match(req,{cacheName:CACHE}).then(hit=>hit||fetch(req)))
 }
})
addEventListener('push',event=>{
 // Generic notice even on shared devices. Never present customer or billing data on the lock screen.
 event.waitUntil(self.registration.showNotification("Darsh Dental Depot",{body:"Open the app to check your updates.",icon:"/mobile/maskable.png",tag:"ddd-update"}))
})
addEventListener("notificationclick",event=>{
 event.notification.close()
 event.waitUntil((async()=>{
 const clients=await self.clients.matchAll({type:"window"})
 const active=clients.find(c=>windowsInApp.has(c.id))
 if(active)return active.focus()
 return self.clients.openWindow("/login?app=1")
 })())
})
`,
    {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
