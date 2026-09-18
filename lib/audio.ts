"use client";

let sharedAudioCtx: AudioContext | null = null;
let isUnlocked = false;
let listenersAttached = false;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  
  if (!sharedAudioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      sharedAudioCtx = new AudioContextClass();
    }
  }
  return sharedAudioCtx;
}

export function unlockAudioContext() {
  if (isUnlocked) return;
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    ctx.resume().then(() => {
      if (ctx.state === "running") {
        isUnlocked = true;
      }
    }).catch(console.error);
  } else if (ctx && ctx.state === "running") {
    isUnlocked = true;
  }
}

export function setupAudioUnlock() {
  if (typeof window === "undefined" || listenersAttached) return;
  listenersAttached = true;
  
  const handleInteraction = () => {
    unlockAudioContext();
    if (isUnlocked) {
      window.removeEventListener("click", handleInteraction);
      window.removeEventListener("keydown", handleInteraction);
      window.removeEventListener("touchstart", handleInteraction);
    }
  };
  window.addEventListener("click", handleInteraction);
  window.addEventListener("keydown", handleInteraction);
  window.addEventListener("touchstart", handleInteraction);
}
