/* LinkUp installation worker v1: network-only, with a generic navigation fallback.
 * No Cache Storage, private response storage, request queues or forced page reloads.
 * Updates activate through the normal worker lifecycle when existing tabs close.
 */
const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LinkUp · Offline</title><style>body{margin:0;background:#000;color:#fff;font:18px/1.6 system-ui,sans-serif}main{max-width:36rem;margin:12vh auto;padding:24px}h1{font-size:2rem}a{display:inline-block;min-height:48px;box-sizing:border-box;padding:10px 20px;border:2px solid #fff;border-radius:8px;color:#fff}a:focus-visible{outline:3px solid #ffcc00;outline-offset:4px}</style></head><body><main><h1>LinkUp is offline</h1><p>Reconnect to the internet to sign in and use your team workspace.</p><p>Private messages and client records are not available on this offline screen.</p><a href="/">Open LinkUp</a></main></body></html>`;

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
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
