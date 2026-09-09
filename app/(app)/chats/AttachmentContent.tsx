"use client";

import { formatDuration, formatFileSize } from "@/lib/chat/format";
import { PaperclipIcon } from "@/components/icons";
import type { MessageAttachment, VoiceMessageInfo } from "@/lib/chat/types";

/**
 * Renders an already-sent attachment or voice message. The storage bucket is private
 * (spec §11), so every playback/download link is a short-lived signed URL — fetched
 * once, in bulk, by ConversationView for every attachment/voice message on screen (see
 * its useEffect calling getAttachmentUrls) and passed down here, rather than each card
 * fetching its own on mount. A conversation with several files used to fire that many
 * concurrent requests on every page load; `url` may be undefined for a moment while
 * that one batched fetch is in flight.
 */
export function AttachmentCard({ attachment, url }: { attachment: MessageAttachment; url: string | undefined }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-disabled={!url}
      className="flex min-h-12 items-center gap-3 rounded-2xl bg-chat-surface-fg/10 px-4 py-2 text-[15px] hover:bg-chat-surface-fg/20 transition-colors"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chat-surface-fg/10">
        <PaperclipIcon aria-hidden="true" />
      </div>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{attachment.fileName}</span>
        <span className="text-[13px] opacity-80">{formatFileSize(attachment.byteSize)}</span>
      </span>
    </a>
  );
}

/** Voice message playback (spec §18) — the audio always remains playable regardless of
 *  whether a transcript exists (spec §19's browser recognition is Chrome/Edge only). */
export function VoicePlayer({ voice, url }: { voice: VoiceMessageInfo; url: string | undefined }) {
  return (
    <div className="flex flex-col gap-2 min-w-[200px]">
      <div className="flex items-center gap-2 text-[15px] font-medium">
        <span aria-hidden="true">🎤</span>
        <span>Voice Message</span>
        <span className="opacity-80 text-[13px] ml-auto">{formatDuration(voice.durationSeconds)}</span>
      </div>
      {url ? (
        <audio controls src={url} className="h-10 w-full rounded-full" />
      ) : (
        <p className="text-[13px] opacity-80">Loading audio…</p>
      )}
      {voice.transcriptStatus === "ready" && voice.transcript && (
        <p className="max-w-sm text-[15px] opacity-90 italic">&ldquo;{voice.transcript}&rdquo;</p>
      )}
      {voice.transcriptStatus === "unsupported" && (
        <p className="text-[13px] opacity-80">Transcript unavailable.</p>
      )}
      {voice.transcriptStatus === "failed" && (
        <p className="text-[13px] opacity-80">Transcript failed.</p>
      )}
    </div>
  );
}
