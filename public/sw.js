/* LinkUp worker v2: network-only plus opt-in incoming-call notifications.
 * No Cache Storage, private response storage, request queues or forced page reloads.
 * Updates activate through the normal worker lifecycle when existing tabs close.
 */
const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LinkUp · Offline</title><style>body{margin:0;background:#000;color:#fff;font:18px/1.6 system-ui,sans-serif}main{max-width:36rem;margin:12vh auto;padding:24px}h1{font-size:2rem}a{display:inline-block;min-height:48px;box-sizing:border-box;padding:10px 20px;border:2px solid #fff;border-radius:8px;color:#fff}a:focus-visible{outline:3px solid #ffcc00;outline-offset:4px}</style></head><body><main><h1>LinkUp is offline</h1><p>Reconnect to the internet to sign in and use your team workspace.</p><p>Private messages and client records are not available on this offline screen.</p><a href="/">Open LinkUp</a></main></body></html>`;

self.addEventListener("install", () => {
  self.skipWaiting?.();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

// LINKUP_CALL_PUSH_V1. Generic, visible alerts only: never store private responses.
const CALL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
self.addEventListener("message", event => {
  if (event.data?.type === "LINKUP_PUSH_VERSION") event.ports?.[0]?.postMessage({ version: 1 });
});
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let payload;
    try { payload = event.data?.json(); } catch { /* Still show a generic visible notification. */ }
    const valid = payload?.v === 1 && typeof payload.callId === "string" && CALL_ID.test(payload.callId)
      && Number.isFinite(payload.expiresAt) && payload.expiresAt <= Date.now() + 75_000;
    const active = valid && payload.expiresAt > Date.now();
    const tag = valid ? `linkup-call-${payload.callId}` : "linkup-call-update";
    if (active && self.registration.getNotifications) {
      try {
        const previous = await self.registration.getNotifications({ tag });
        previous.forEach(n => n.close?.());
      } catch { /* ignore */ }
    }
    await self.registration.showNotification(active ? "Incoming LinkUp call" : "LinkUp call update", {
      body: active ? "Tap to open LinkUp and answer." : "Open LinkUp to check your calls.",
      icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
      tag,
      requireInteraction: Boolean(active),
      renotify: Boolean(active),
      vibrate: active ? [500, 250, 500, 250, 500, 250, 500] : undefined,
      data: { callId: valid ? payload.callId : null },
    });
    if (active && self.clients?.matchAll) {
      try {
        const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const client of windows) {
          client.postMessage?.({ type: "LINKUP_INCOMING_CALL", callId: payload.callId, expiresAt: payload.expiresAt });
        }
      } catch { /* ignore client wakeup errors */ }
    }
  })());
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const id = event.notification.data?.callId;
  const target = new URL(typeof id === "string" && CALL_ID.test(id) ? `/incoming-call?call=${id}` : "/chats", self.location.origin);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // Never replace an active conference or another application route.
    const existing = windows.find(client => client.url === target.href);
    if (existing) { await existing.focus(); return; }
    await self.clients.openWindow(target.href);
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || request.mode !== "navigate" ||
      url.origin !== self.location.origin || url.pathname.startsWith("/api/") ||
      request.headers.get("RSC") === "1") return;

  // Preserve request credentials/headers and let normal server auth decide access.
  // Never serve stored authenticated HTML or replay an offline mutation.
  event.respondWith(fetch(request, { cache: "no-store" }).catch(() => new Response(OFFLINE_PAGE, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    },
  })));
});
