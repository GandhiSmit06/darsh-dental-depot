import { bootScript } from "@/lib/site/theme";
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
// Paint the installed launch locally, never cache the storefront or identity.
const opening=${JSON.stringify('<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover"><script>'+bootScript+'</script></head><body>')}
function launch(req){
 const encoder=new TextEncoder()
 return new Response(new ReadableStream({
  async start(controller){
   controller.enqueue(encoder.encode(opening))
   let html
   try{
    const response=await fetch(req,{cache:'no-store',redirect:'error'})
    if(!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) throw Error()
    const page=await response.text()
    // Resume after the server's equivalent inline boot script.
    const start=page.indexOf('<link rel="apple-touch-icon"')
    if(start<0 || start>page.indexOf('</head>')) throw Error()
    html=page.slice(start)
   }catch{
    const offline=await caches.match(OFFLINE,{cacheName:CACHE}).catch(()=>null)
    html=offline ? (await offline.text()).split('<head>').pop() : '</head><body>Unable to connect. <a href="/">Retry</a></body></html>'
   }
   // Chromium waits for body before first paint. Restore the live head nodes
   // before the parser merges the incoming body attributes into our open body.
   const restore='<script>for(const node of [...document.body.children])if(node.matches("link,meta,title,style"))document.head.append(node);document.currentScript.remove()</script>'
   controller.enqueue(encoder.encode(html.replace('</head>',()=>restore)))
   controller.close()
  }
 }),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})
}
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
 if(req.mode==='navigate' && url.pathname==='/' && url.search==='?app=1' && !req.isReload){
  event.respondWith(launch(req)); return
 }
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
