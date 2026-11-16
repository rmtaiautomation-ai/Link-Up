"use client";

import { useState } from "react";
import type { ClientNote } from "@/lib/clients/types";
import { addClientNote } from "@/lib/clients/actions";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { LocalizedTime } from "@/components/ui/LocalizedTime";

export function ClientNotesArea({ clientId, notes }: { clientId: string; notes: ClientNote[] }) {
  const [text, setText] = useState("");
  const [isPending, setIsPending] = useState(false);

  const handlePost = async () => {
    if (!text.trim()) return;
    setIsPending(true);
    await addClientNote(clientId, text);
    setText("");
    setIsPending(false);
  };

  const notesSpeech =
    text.trim().length > 0
      ? `Internal note draft: ${text.trim()}`
      : `Internal notes. ${
          notes.length === 0
            ? "No notes yet."
            : `${notes.length} notes: ` +
              notes.map((n) => `From ${n.authorName || "Team member"}: ${n.text}`).join(". ")
        }`;

  return (
    <section aria-label="Internal Notes" className="flex min-w-0 flex-col rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div className="mb-4 flex min-h-7 items-center justify-between gap-2 border-b border-border pb-4">
        <h2 className="text-xl font-bold text-text">Notes</h2>
      </div>

      <div className="flex flex-1 flex-col">
        {/* Note Input */}
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3 rounded-lg border-2 border-border bg-surface p-3.5 transition-colors focus-within:ring-2 focus-within:ring-focus">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={isPending}
              placeholder="Add an internal note about this client..."
              className="min-w-0 flex-1 resize-y bg-transparent text-base font-medium text-text placeholder:text-muted focus:outline-none disabled:opacity-50"
              rows={3}
            />
            <ReadAloudButton textToRead={notesSpeech} iconSize={20} hoverOnly={false} />
          </div>
          <div className="flex justify-end mt-2.5">
            <button 
              onClick={handlePost}
              disabled={isPending || !text.trim()}
              className="bg-accent hover:bg-accent-hover text-accent-fg px-5 py-2 rounded-lg text-sm font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
            >
              {isPending ? "Posting..." : "Post Note"}
            </button>
          </div>
        </div>
        
        <div className="space-y-3">
          {notes.length === 0 ? (
            <p className="text-base text-muted font-medium">No notes yet.</p>
          ) : (
            notes.map(note => (
              <div key={note.id} className="group p-4 rounded-lg bg-surface border-2 border-border">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-text">{note.authorName || "Team Member"}</span>
                    <ReadAloudButton
                      textToRead={`Note from ${note.authorName || "Team Member"}: ${note.text}`}
                      iconSize={18}
                    />
                  </div>
                  <span className="text-xs text-muted font-medium"><LocalizedTime value={note.createdAt} options={{
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit"
                  }} /></span>
                </div>
                <p className="text-sm text-text font-medium whitespace-pre-wrap leading-relaxed">{note.text}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
