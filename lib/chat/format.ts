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
      if (parsed.event === "ended") return "📞 Call ended";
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
