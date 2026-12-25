// アプリの部品をスマホに置いておき、電波がなくても開けるようにする
const V="shoton-v13",SHELL=["./","index.html","core.js?v=13","app.js?v=13","video.html","help.js?v=13","video.js?v=13","mediabunny.min.mjs","aac-encoder.min.mjs","film.cube?v=13","manifest.webmanifest","icon-192.png","icon-512.png"];
addEventListener("install",e=>{skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(x=>new Request(x,{cache:"reload"})))))});
addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==V&&k!=="shoton-share")await caches.delete(k);await clients.claim()})()));
addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method==="POST"&&u.pathname.endsWith("/share")){e.respondWith((async()=>{ // ギャラリーの「共有」から受け取る
    const d=await r.formData(),c=await caches.open("shoton-share");let i=0;
    for(const f of d.getAll("photos"))await c.put("in-"+Date.now()+"-"+i++,new Response(f,{headers:{"content-type":f.type||"image/jpeg","x-name":encodeURIComponent(f.name)}}));
    return Response.redirect("./?shared",303)})());return}
  if(r.method!=="GET")return;
  e.respondWith((async()=>{const c=await caches.open(V);try{const x=await fetch(r.url.startsWith(location.origin)?new Request(r.url,{cache:"no-cache"}):r);if(x.ok||x.type==="opaque")c.put(r,x.clone());return x}catch(err){return await c.match(r,{ignoreSearch:true})||Response.error()}})());
});
