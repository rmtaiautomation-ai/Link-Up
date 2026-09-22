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

export function playNotificationSound() {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    // A pleasant "ding" sound
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
    osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.5);
    
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  } catch (err) {
    console.error("Audio API error:", err);
  }
}

export function playMessageSound() {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    // A soft "pop" sound for chat messages
    osc.type = "sine";
    osc.frequency.setValueAtTime(440, ctx.currentTime); // A4
    osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.1);
    
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.1);
  } catch (err) {
    console.error("Audio API error:", err);
  }
}
