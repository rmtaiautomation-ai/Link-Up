let pending: Promise<typeof import("./audio-client")> | undefined;

/** Download only. Never constructs a call object or opens a microphone. */
export function loadDailyAudio() {
  pending ??= import("./audio-client").catch(error => { pending = undefined; throw error; });
  return pending;
}

export function preloadDailyAudio() {
  void loadDailyAudio().catch(() => { /* A deliberate join retries failed downloads. */ });
}
