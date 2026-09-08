"use client";

import { useEffect, useState } from "react";
import { getAttachmentUrl } from "@/lib/chat/actions";
import { formatDuration, formatFileSize } from "@/lib/chat/format";
import { PaperclipIcon } from "@/components/icons";
import type { MessageAttachment, VoiceMessageInfo } from "@/lib/chat/types";

/**
 * Renders an already-sent attachment or voice message. The storage bucket is private
 * (spec §11), so every playback/download link is a short-lived signed URL fetched on
 * mount, never a stored public path.
 */
export function AttachmentCard({ attachment }: { attachment: MessageAttachment }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getAttachmentUrl(attachment.storagePath).then((result) => {
      if (!cancelled && result.ok) setUrl(result.url);
    });
    return () => {
      cancelled = true;
    };
  }, [attachment.storagePath]);

  return (
    <a
      href={url ?? undefined}
      target="_blank"
      rel="noreferrer"
      aria-disabled={!url}
      className="flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] border border-chat-border px-3 py-2 text-base text-chat-surface-fg hover:bg-chat-surface-fg/10"
    >
      <PaperclipIcon aria-hidden="true" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{attachment.fileName}</span>
        <span className="text-base text-chat-surface-muted">{formatFileSize(attachment.byteSize)}</span>
      </span>
    </a>
  );
}

/** Voice message playback (spec §18) — the audio always remains playable regardless of
 *  whether a transcript exists (spec §19's browser recognition is Chrome/Edge only). */
export function VoicePlayer({ voice }: { voice: VoiceMessageInfo }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getAttachmentUrl(voice.storagePath).then((result) => {
      if (!cancelled && result.ok) setUrl(result.url);
    });
    return () => {
      cancelled = true;
    };
  }, [voice.storagePath]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-base text-chat-surface-fg">
        <span aria-hidden="true">🎤</span>
        <span>Voice Message</span>
        <span className="text-chat-surface-muted">{formatDuration(voice.durationSeconds)}</span>
      </div>
      {url ? (
        <audio controls src={url} className="h-10 max-w-full" />
      ) : (
        <p className="text-base text-chat-surface-muted">Loading audio…</p>
      )}
      {voice.transcriptStatus === "ready" && voice.transcript && (
        <p className="max-w-sm text-base text-chat-surface-muted italic">&ldquo;{voice.transcript}&rdquo;</p>
      )}
      {voice.transcriptStatus === "unsupported" && (
        <p className="text-base text-chat-surface-muted">Transcript unavailable in the sender&rsquo;s browser.</p>
      )}
      {voice.transcriptStatus === "failed" && (
        <p className="text-base text-chat-surface-muted">Transcript could not be generated.</p>
      )}
    </div>
  );
}
