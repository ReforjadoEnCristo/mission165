/* Mission 165 offline shell.
   Caches same-origin pages and images so a reload works without a network.
   Does not intercept the sync host. The sync request shape is unchanged. */
var CACHE = "m165-v4-shell-1";
var CORE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./sw.js",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./anat_front.jpg",
  "./anat_back.jpg",
  "./goal_look.jpg"
];

self.addEventListener("install", function(event){
  event.waitUntil(
    caches.open(CACHE).then(function(cache){
      return cache.addAll(CORE).then(function(){
        return fetch("./index.html").then(function(res){ return res.text(); }).then(function(html){
          var found = {};
          var re = /(?:\.\/)?((?:ex|anat|goal)_[A-Za-z0-9_]+\.jpg|icon-\d+\.png|apple-touch-icon\.png)/g;
          var m;
          while ((m = re.exec(html))){
            found["./" + m[1].replace(/^\.\//, "")] = 1;
          }
          var extra = Object.keys(found);
          return Promise.all(extra.map(function(url){
            return cache.add(url).catch(function(){ return null; });
          }));
        });
      });
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(key){ return key !== CACHE; }).map(function(key){
        return caches.delete(key);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(event){
  var req = event.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).then(function(res){
      var copy = res.clone();
      caches.open(CACHE).then(function(cache){ cache.put(req, copy); });
      return res;
    }).catch(function(){
      return caches.match(req).then(function(hit){
        if (hit) return hit;
        if (req.mode === "navigate" || url.pathname.endsWith("/index.html") || url.pathname.endsWith("/")){
          return caches.match("./index.html");
        }
        return new Response("", {status: 504, statusText: "Offline"});
      });
    })
  );
});
