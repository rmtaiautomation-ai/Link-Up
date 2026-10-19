"use client";

import { useRef, useState, useTransition } from "react";
import { sendVoiceMessage } from "@/lib/chat/actions";
import { Button } from "@/components/ui/Button";
import { MicrophoneIcon } from "@/components/icons";
import { formatDuration } from "@/lib/chat/format";
import type { TranscriptStatus } from "@/lib/chat/types";

/**
 * Voice messages — spec §17, §18, §19. Tap the microphone → recording starts; Stop →
 * recording stops; Preview → the person can listen before deciding; then Send or
 * Discard. A recording never sends itself the moment you stop it.
 *
 * Transcription runs live, during recording, using the browser's own SpeechRecognition
 * — no external API, no key, no bill (documented cost: $0, per the decision recorded in
 * MODULE-4-PLAN.md). It is Chrome/Edge only; transcriptStatus is 'unsupported' rather
 * than a failure everywhere else, and the audio itself always stays playable regardless
 * (spec §18).
 */

// The Web Speech API has no official TypeScript lib entry; this is the minimal shape
// this component actually uses.
type SpeechRecognitionResultLike = { 0: { transcript: string }; isFinal: boolean };
type SpeechRecognitionEventLike = { results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): SpeechRecognitionLike | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

function pickMimeType(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  for (const type of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(type)) return type;
  }
  return "audio/webm";
}

type RecorderState = "idle" | "recording" | "preview";

export function VoiceRecorder({
  conversationId,
  onActiveChange,
  onSent,
}: {
  conversationId: string;
  onSent?: () => void;
  /** Fires with true once recording starts, false once back to idle — lets the
   *  composer make room by hiding the text field and Send button while this is active. */
  onActiveChange?: (active: boolean) => void;
}) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const blobRef = useRef<Blob | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef<string>("");
  const transcriptStatusRef = useRef<TranscriptStatus>("unsupported");

  function cleanupStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
  }

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      transcriptRef.current = "";

      const recorder = new MediaRecorder(stream, { mimeType: pickMimeType() });
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;

      const recognition = getSpeechRecognition();
      if (recognition) {
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.onresult = (event) => {
          let combined = "";
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i]![0].transcript;
          }
          transcriptRef.current = combined.trim();
        };
        recognition.onerror = () => {
          transcriptStatusRef.current = "failed";
        };
        transcriptStatusRef.current = "pending";
        recognition.start();
        recognitionRef.current = recognition;
      } else {
        transcriptStatusRef.current = "unsupported";
      }

      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
      setState("recording");
      onActiveChange?.(true);
    } catch {
      setError("Microphone access was not granted.");
      cleanupStream();
    }
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
      blobRef.current = blob;
      setPreviewUrl(URL.createObjectURL(blob));
      if (transcriptStatusRef.current === "pending") {
        transcriptStatusRef.current = transcriptRef.current ? "ready" : "failed";
      }
      setState("preview");
      cleanupStream();
    };
    recorder.stop();
  }

  function discard() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    blobRef.current = null;
    setState("idle");
    setSeconds(0);
    onActiveChange?.(false);
  }

  function send() {
    const blob = blobRef.current;
    if (!blob) return;

    const formData = new FormData();
    formData.set("audio", new File([blob], "voice-message.webm", { type: blob.type }));
    formData.set("duration", String(seconds));
    formData.set("transcript", transcriptRef.current);
    formData.set("transcriptStatus", transcriptStatusRef.current);

    startTransition(async () => {
      const result = await sendVoiceMessage(conversationId, formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      discard();
      onSent?.();
    });
  }

  if (state === "idle") {
    return (
      <>
        <button
          type="button"
          onClick={() => void startRecording()}
          aria-label="Record a voice message"
          className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-control)] border border-chat-border text-chat-surface-fg hover:bg-chat-surface-fg/10"
        >
          <MicrophoneIcon aria-hidden="true" />
        </button>
        {error && (
          <p role="alert" className="text-base text-danger">
            {error}
          </p>
        )}
      </>
    );
  }

  if (state === "recording") {
    return (
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-2 text-base text-chat-surface-fg" role="status">
          <span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" />
          Recording {formatDuration(seconds)}
        </span>
        <Button type="button" variant="secondary" onClick={stopRecording} aria-label="Stop recording">
          Stop
        </Button>
      </div>
    );
  }

  // preview
  return (
    <div className="flex flex-1 flex-wrap items-center gap-3">
      {previewUrl && (
        <audio controls src={previewUrl} className="h-10 max-w-[220px]" />
      )}
      <Button type="button" onClick={send} disabled={isPending} aria-label="Send voice message">
        Send
      </Button>
      <Button type="button" variant="quiet" onClick={discard} disabled={isPending} aria-label="Discard recording">
        Discard
      </Button>
      {error && (
        <p role="alert" className="w-full text-base text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
