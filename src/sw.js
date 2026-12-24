// Pages: network first, so a new version is seen at once. Everything else: cache first, because names change with content.
const BUILD = "fyr-__BUILD__", SHELL = __SHELL__;
self.addEventListener("install", e => e.waitUntil(caches.open(BUILD).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("fyr-") && n !== BUILD).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== "GET" || u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname)) return;
  const keep = r => { if (r.ok && r.type === "basic") { const c = r.clone(); e.waitUntil(caches.open(BUILD).then(x => x.put(e.request, c))) } return r };
  const fresh = e.request.mode === "navigate" || /\.(json|xml)$/.test(u.pathname) || u.pathname.includes("/games/");
  e.respondWith(fresh
    ? fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r ?? caches.match(scope.href)).then(r => r ?? Response.error()))
    : caches.match(e.request).then(r => r ?? fetch(e.request).then(keep)));
});
