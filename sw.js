/* Mission 165 offline shell.
   Caches this app's pages and images so a reload works without a network.
   Only Mission 165 caches are deleted on activate. Other caches on this origin stay.
   The sync host is not intercepted, and the sync request shape is unchanged. */
var CACHE_PREFIX = "m165-";
var CACHE = "m165-v4-shell-2";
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

function isAppAsset(url){
  if (url.origin !== self.location.origin) return false;
  var path = url.pathname || "";
  if (path === "/" || /\/index\.html$/.test(path) || /\/sw\.js$/.test(path) || /\/manifest\.json$/.test(path)) return true;
  return /\/(?:ex_|anat_|goal_|icon-|apple-touch-icon)[^/]*\.(?:jpg|png)$/.test(path);
}

self.addEventListener("install", function(event){
  event.waitUntil(
    caches.open(CACHE).then(function(cache){
      return cache.addAll(CORE).then(function(){
        return fetch("./index.html").then(function(res){ return res.text(); }).then(function(html){
          var found = {};
          var re = /(?:\.\/)?((?:ex|anat|goal)_[A-Za-z0-9_]+\.jpg|icon-\d+\.png|apple-touch-icon\.png)/g;
          var match;
          while ((match = re.exec(html))){
            found["./" + match[1].replace(/^\.\//, "")] = 1;
          }
          return Promise.all(Object.keys(found).map(function(assetUrl){
            return cache.add(assetUrl).catch(function(){ return null; });
          }));
        });
      });
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(key){
        return key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE;
      }).map(function(key){ return caches.delete(key); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(event){
  var req = event.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (!isAppAsset(url)) return;
  event.respondWith(
    fetch(req).then(function(res){
      var copy = res.clone();
      caches.open(CACHE).then(function(cache){ cache.put(req, copy); });
      return res;
    }).catch(function(){
      return caches.match(req).then(function(hit){
        if (hit) return hit;
        if (req.mode === "navigate" || /\/index\.html$/.test(url.pathname) || url.pathname.endsWith("/")){
          return caches.match("./index.html");
        }
        return new Response("", {status: 504, statusText: "Offline"});
      });
    })
  );
});
