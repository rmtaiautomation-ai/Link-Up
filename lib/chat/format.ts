/** Presentation-only formatting for Chat. No "server-only" import — safe client-side. */

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

/**
 * Formats a call duration in seconds into a human-friendly hours/minutes/seconds label
 * (e.g., "45s", "3m 49s", "1h 15m"). Returns null if duration is 0 or not provided.
 */
export function formatCallDuration(durationSeconds?: number | null): string | null {
  if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return null;
  }
  const total = Math.round(durationSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

/**
 * Converts raw message bodies, voice messages, and call_logs into friendly chat preview text.
 * Ensures call events (ended, started, missed, declined, cancelled) display human-readable status
 * rather than raw JSON strings.
 */
export function formatMessagePreview(body: string | null | undefined, kind?: string | null): string {
  if (kind === "voice") return "🎤 Voice message";
  if (!body) return "";

  const trimmed = body.trim();
  if (kind === "call_log" || (trimmed.startsWith("{") && trimmed.endsWith("}"))) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.event === "ended") {
        const dur = formatCallDuration(parsed.durationSeconds);
        return dur ? `📞 Call ended · ${dur}` : "📞 Call ended";
      }
      if (parsed.event === "started") return "📞 Call started";
      if (parsed.event === "missed") return "📞 Missed call";
      if (parsed.event === "declined") return "📞 Call declined";
      if (parsed.event === "cancelled") return "📞 Cancelled call";
      if (parsed.event) return "📞 Call";
    } catch {
      // Fall through to trimmed body
    }
  }

  return trimmed;
}
