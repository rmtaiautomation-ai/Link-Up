"use client";

import { useEffect, useState, useTransition } from "react";
import type { ChatMessage, SavedDriveDocInfo } from "@/lib/chat/types";
import { getDriveSavePreview, saveMessageToGoogleDoc } from "@/lib/chat/drive-actions";
import { GoogleIcon } from "@/components/icons";

export type SaveToDriveModalProps = {
  isOpen: boolean;
  onClose: () => void;
  message: ChatMessage | null;
  onSavedSuccess: (doc: SavedDriveDocInfo) => void;
};

export function SaveToDriveModal({
  isOpen,
  onClose,
  message,
  onSavedSuccess,
}: SaveToDriveModalProps) {
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [title, setTitle] = useState("");
  const [folderName, setFolderName] = useState("");
  const [confidence, setConfidence] = useState<"high" | "low">("high");
  const [isFallback, setIsFallback] = useState(false);
  const [alreadySaved, setAlreadySaved] = useState(false);
  const [existingDoc, setExistingDoc] = useState<SavedDriveDocInfo | undefined>(undefined);
  const [includeFooter, setIncludeFooter] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successDoc, setSuccessDoc] = useState<SavedDriveDocInfo | null>(null);
  const [isSaving, startTransition] = useTransition();

  // Load title & routing preview when opening
  useEffect(() => {
    let active = true;

    if (isOpen && message) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingPreview(true);
      setError(null);
      setSuccessDoc(null);

      // Check if the message already has a saved doc attached
      if (message.savedDriveDoc) {
        setAlreadySaved(true);
        setExistingDoc(message.savedDriveDoc);
      }

      getDriveSavePreview(message.id)
        .then((res) => {
          if (!active) return;
          if (res.ok) {
            setTitle(res.preview.title);
            setFolderName(res.preview.folderName);
            setConfidence(res.preview.confidence);
            setIsFallback(res.preview.isFallback);
            if (res.preview.alreadySaved && res.preview.existingDoc) {
              setAlreadySaved(true);
              setExistingDoc(res.preview.existingDoc);
            }
          } else {
            setError(res.error);
          }
        })
        .catch((err: unknown) => {
          if (!active) return;
          console.error("[SaveToDriveModal] preview error:", err);
          setError("Failed to load document preview.");
        })
        .finally(() => {
          if (active) setLoadingPreview(false);
        });
    }

    return () => {
      active = false;
    };
  }, [isOpen, message]);

  // Handle ESC key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen && !isSaving) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen || !message) return null;

  function handleSave(forceNewCopy: boolean = false) {
    if (!message) return;
    setError(null);

    const targetTitle = title.trim();
    if (!targetTitle) {
      setError("Please specify a document title.");
      return;
    }

    startTransition(async () => {
      const res = await saveMessageToGoogleDoc({
        messageId: message.id,
        title: targetTitle,
        folderName,
        forceNewCopy,
        includeFooter,
      });

      if (res.ok) {
        setSuccessDoc(res.doc);
        onSavedSuccess(res.doc);
      } else if (res.alreadySaved && res.existingDoc) {
        setAlreadySaved(true);
        setExistingDoc(res.existingDoc);
      } else {
        setError(res.error);
      }
    });
  }

  function handleOpenExisting() {
    if (existingDoc?.driveUrl) {
      window.open(existingDoc.driveUrl, "_blank", "noopener,noreferrer");
      onClose();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-drive-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-lg rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-border mb-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-raised border border-border text-primary">
              <GoogleIcon width={22} height={22} />
            </span>
            <div>
              <h2 id="save-drive-title" className="text-lg font-bold tracking-tight text-text">
                Save to Google Drive
              </h2>
              <p className="text-xs text-muted">Create a native Google Doc in your Drive</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-text hover:bg-surface-raised transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Loading state */}
        {loadingPreview ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-sm text-muted">Analyzing document title and folder routing...</p>
          </div>
        ) : successDoc ? (
          /* Success state (§23) */
          <div className="flex flex-col gap-5 py-2">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-400">
              <div className="flex items-start gap-3">
                <span className="text-xl">✅</span>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-emerald-400">
                    Saved to Google Drive!
                  </p>
                  <p className="text-xs text-muted mt-1">
                    Your native Google Doc was created in folder &ldquo;{successDoc.driveFolderName}&rdquo;.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface-raised p-4 flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">Document Title</span>
              <p className="text-base font-bold text-text break-words">{successDoc.driveFileName}</p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-5 rounded-[var(--radius-control)] border border-border text-sm font-semibold text-text hover:bg-surface-raised transition-colors"
              >
                Close
              </button>
              <a
                href={successDoc.driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="min-h-11 px-5 inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-primary hover:brightness-110 text-white text-sm font-semibold shadow transition-all active:scale-95"
              >
                Open in Google Docs
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        ) : alreadySaved && existingDoc ? (
          /* Duplicate warning state (§22, §41) */
          <div className="flex flex-col gap-5">
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-amber-300">
              <div className="flex items-start gap-3">
                <span className="text-xl shrink-0">⚠️</span>
                <div>
                  <p className="text-sm font-bold text-amber-300">
                    This message was already saved to Google Drive.
                  </p>
                  <p className="text-xs text-amber-200/80 mt-1">
                    A Google Doc was previously created from this message in folder &ldquo;{existingDoc.driveFolderName}&rdquo;.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface-raised p-4 flex flex-col gap-2">
              <div className="flex justify-between items-center text-xs text-muted">
                <span>Existing File Name</span>
                <span>Saved on {new Date(existingDoc.savedAt).toLocaleDateString()}</span>
              </div>
              <p className="text-base font-semibold text-text break-words">
                {existingDoc.driveFileName}
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm text-danger font-medium">
                {error}
              </p>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="w-full sm:w-auto min-h-11 px-4 rounded-[var(--radius-control)] border border-border text-sm font-semibold text-text hover:bg-surface-raised transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSave(true)}
                disabled={isSaving}
                className="w-full sm:w-auto min-h-11 px-4 rounded-[var(--radius-control)] border border-border bg-surface-raised text-sm font-semibold text-text hover:bg-surface-raised/80 transition-colors"
              >
                {isSaving ? "Saving..." : "Save Another Copy"}
              </button>
              <button
                type="button"
                onClick={handleOpenExisting}
                disabled={isSaving}
                className="w-full sm:w-auto min-h-11 px-5 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary hover:brightness-110 text-white text-sm font-semibold shadow transition-all active:scale-95"
              >
                Open Existing Document
                <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
        ) : (
          /* Normal save confirmation form (§18) */
          <div className="flex flex-col gap-5">
            {/* Title field */}
            <div className="flex flex-col gap-2">
              <label htmlFor="doc-title-input" className="text-sm font-semibold text-text flex items-center justify-between">
                <span>Document Title</span>
                {confidence === "high" ? (
                  <span className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    Auto-detected
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    Please confirm title
                  </span>
                )}
              </label>

              {confidence === "low" && (
                <p className="text-xs text-amber-300/90 bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20">
                  What should the document be called? We couldn&apos;t detect a clear title from the text.
                </p>
              )}

              <input
                id="doc-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter document title..."
                disabled={isSaving}
                maxLength={150}
                className="min-h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface-raised px-3 text-base text-text focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            {/* Destination folder preview (§14-§19) */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-semibold text-text flex items-center justify-between">
                <span>Destination Folder</span>
                <span className="text-[11px] text-muted">
                  {isFallback ? "Fallback folder" : "Routing rule matched"}
                </span>
              </label>
              <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-border bg-surface-raised px-3 py-2.5 text-sm text-text">
                <span className="text-base" aria-hidden="true">📁</span>
                <span className="font-semibold text-text">{folderName}</span>
                {isFallback && (
                  <span className="ml-auto text-xs text-muted italic">Uncategorized</span>
                )}
              </div>
            </div>

            {/* Message preview snippet */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">Text Preview</span>
              <div className="rounded-lg border border-border/60 bg-surface-raised/50 p-3 text-xs text-muted font-mono max-h-24 overflow-y-auto whitespace-pre-wrap break-words">
                {message.body}
              </div>
            </div>

            {/* Optional source metadata footer (§25) */}
            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-text select-none">
              <input
                type="checkbox"
                checked={includeFooter}
                onChange={(e) => setIncludeFooter(e.target.checked)}
                disabled={isSaving}
                className="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
              <span>Include source metadata footer (Robots Helper Chat, user, date)</span>
            </label>

            {error && (
              <p role="alert" className="text-sm text-danger font-medium">
                {error}
              </p>
            )}

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="min-h-11 px-4 rounded-[var(--radius-control)] border border-border text-sm font-semibold text-text hover:bg-surface-raised transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSave(false)}
                disabled={isSaving || !title.trim()}
                className="min-h-11 px-5 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary hover:brightness-110 text-white text-sm font-semibold shadow transition-all active:scale-95 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Saving to Drive...</span>
                  </>
                ) : (
                  <>
                    <GoogleIcon width={16} height={16} />
                    <span>Save to Google Drive</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
