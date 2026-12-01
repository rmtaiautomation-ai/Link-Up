"use client";

/**
 * Runs a repeating interval inside an inline Web Worker when supported so Chrome/Edge
 * Intensive Wake Up Throttling (which caps hidden window setIntervals to >=60s after
 * 5 minutes in the background) cannot stall incoming-call checks or session refreshes.
 * Falls back cleanly to standard setInterval in SSR/test environments.
 */
export function createUnthrottledInterval(
  callback: () => void,
  intervalMs: number,
): () => void {
  if (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof Blob !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    let blobUrl: string | null = null;
    try {
      const script = [
        "let timer = null;",
        "self.onmessage = function(e) {",
        "  if (e.data && e.data.cmd === 'start') {",
        "    if (timer) clearInterval(timer);",
        "    timer = setInterval(function() { self.postMessage('tick'); }, e.data.ms);",
        "  } else if (e.data && e.data.cmd === 'stop') {",
        "    if (timer) clearInterval(timer);",
        "    timer = null;",
        "  }",
        "};",
      ].join("\n");
      const blob = new Blob([script], { type: "application/javascript" });
      blobUrl = URL.createObjectURL(blob);
      const worker = new Worker(blobUrl);
      worker.onmessage = () => {
        callback();
      };
      worker.postMessage({ cmd: "start", ms: intervalMs });

      return () => {
        try {
          worker.postMessage({ cmd: "stop" });
          worker.terminate();
        } catch {
          /* ignore termination errors */
        }
        if (blobUrl && typeof URL.revokeObjectURL === "function") {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {
            /* ignore */
          }
        }
      };
    } catch {
      if (blobUrl && typeof URL.revokeObjectURL === "function") {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          /* ignore */
        }
      }
    }
  }

  const timer = setInterval(callback, intervalMs);
  return () => clearInterval(timer);
}

/**
 * Holds a shared Web Lock while LinkUp's incoming-call listener is mounted.
 * Chrome Memory Saver and Edge Sleeping Tabs treat active Web Locks as a signal
 * not to freeze or discard an idle background tab after 1-2+ hours.
 * Uses shared mode so multiple open LinkUp tabs never block one another.
 */
export function acquireCallListenerLock(): () => void {
  if (
    typeof navigator === "undefined" ||
    !("locks" in navigator) ||
    typeof navigator.locks?.request !== "function"
  ) {
    return () => {};
  }

  let released = false;
  let releaseLock: (() => void) | null = null;

  try {
    void navigator.locks
      .request(
        "linkup-active-call-listener",
        { mode: "shared" },
        () =>
          new Promise<void>((resolve) => {
            if (released) {
              resolve();
              return;
            }
            releaseLock = resolve;
          }),
      )
      .catch(() => {
        /* ignore lock request rejection in restricted contexts */
      });
  } catch {
    /* ignore */
  }

  return () => {
    released = true;
    if (releaseLock) {
      releaseLock();
      releaseLock = null;
    }
  };
}
