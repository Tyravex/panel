/* Cache only the public recovery shell. Never cache authenticated HTML or API data. */
const recoveryCache = "tyravex-update-recovery-v1";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(recoveryCache)
      .then((cache) =>
        cache.addAll([
          "/update-recovery.html",
          "/update-recovery.js",
          "/update-recovery-translations.json",
        ]),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("message", (event) => {
  if (
    event.data?.type !== "TYRAVEX_UPDATE_RECOVERY" ||
    !event.source?.url ||
    new URL(event.source.url).origin !== self.location.origin
  )
    return;
  event.waitUntil(
    caches
      .open(recoveryCache)
      .then((cache) =>
        event.data.active === true
          ? cache.put(
              "/update-recovery-active",
              new Response(JSON.stringify({ expires: Date.now() + 86400000 })),
            )
          : cache.delete("/update-recovery-active"),
      ),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (
    ["/update-recovery.js", "/update-recovery-translations.json"].includes(
      url.pathname,
    )
  ) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request)),
    );
    return;
  }
  if (
    event.request.mode !== "navigate" ||
    !['/admin/updates', '/admin/settings/system/updates'].includes(url.pathname)
  )
    return;
  event.respondWith(
    fetch(event.request)
      .then(async (response) => {
        const marker = await caches.match("/update-recovery-active");
        if (marker && (await marker.json()).expires > Date.now()) {
          try {
            const probe = await fetch("/api/status/build", {
              cache: "no-store",
              signal: AbortSignal.timeout(3000),
            });
            if (probe.status >= 500)
              return (await caches.match("/update-recovery.html")) || response;
          } catch {
            return (await caches.match("/update-recovery.html")) || response;
          }
        }
        if (response.status < 500) return response;
        return caches
          .match("/update-recovery.html")
          .then((cached) => cached || response);
      })
      .catch(() => caches.match("/update-recovery.html")),
  );
});
