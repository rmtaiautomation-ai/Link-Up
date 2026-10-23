/** Open synchronously from the click so popup protection does not delay entry. */
export function openPendingMeetingTab(options?: { calleeName: string }) {
  const tab = window.open("about:blank", "_blank");
  if (tab) {
    // Static markup only: never interpolate caller names, tokens or other data.
    tab.document.write(`<!doctype html><html lang="en"><head><title>Connecting · Robots Helper</title>
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#020617;color:#fff;font-family:system-ui,sans-serif;text-align:center}main{padding:24px;max-width:420px}.icon{position:relative;width:96px;height:96px;margin:0 auto 32px;display:grid;place-items:center;border-radius:50%;background:#3b82f619;color:#60a5fa}.ring{position:absolute;inset:0;border:2px solid #3b82f633;border-top-color:#60a5fa;border-radius:50%;animation:spin 1s linear infinite}h1{font-size:28px;letter-spacing:-.5px}p{color:#94a3b8;line-height:1.6}small{color:#64748b}@keyframes spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.ring{animation:none}}</style></head>
      <body><main><div class="icon" aria-hidden="true"><span class="ring"></span><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg></div><div role="status"><h1>Connecting to your meeting…</h1><p>Preparing your meeting. Please keep this tab open.</p></div><small>Robots Helper · Audio meeting</small></main></body></html>`);
    tab.document.close();
    if (options) {
      const doc = tab.document;
      doc.title = "Calling · Robots Helper";
      const name = options.calleeName.trim() || "Contact";
      const heading = doc.querySelector("h1");
      if (heading) heading.textContent = `Calling ${name}…`;
      const message = doc.querySelector("[role=status] p");
      if (message) message.textContent = "Placing your call…";
      const icon = doc.querySelector(".icon");
      if (icon) {
        // User names are text nodes, never HTML, attributes or executable code.
        icon.replaceChildren();
        icon.textContent = name.charAt(0).toUpperCase();
        icon.setAttribute("style", "font-size:36px;font-weight:700;box-shadow:0 0 0 16px #2563eb14;animation:pulse 1.6s ease-in-out infinite");
        const style = doc.createElement("style");
        style.textContent = "@keyframes pulse{50%{box-shadow:0 0 0 26px #2563eb08}}@media(prefers-reduced-motion:reduce){.icon{animation:none!important}}h1{overflow-wrap:anywhere}";
        doc.head.append(style);
      }
    }
  }
  return tab;
}
