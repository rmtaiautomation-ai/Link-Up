"use client";

import { useState } from "react";
import type { ClientNote } from "@/lib/clients/types";
import { addClientNote } from "@/lib/clients/actions";
import { EditIcon } from "@/components/icons";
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

  return (
    <section aria-label="Internal Notes" className="group flex flex-col">
      <div className="flex items-center gap-3 mb-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-chats/15 text-card-chats"
        >
          <EditIcon />
        </span>
        <div className="flex items-center gap-2.5">
          <h2 className="text-xl font-bold uppercase tracking-wide text-text">
            Internal Notes
          </h2>
          <ReadAloudButton
            textToRead={`Internal notes. ${notes.length === 0 ? "No notes yet." : `${notes.length} notes: ` + notes.map(n => `From ${n.authorName || 'Team member'}: ${n.text}`).join('. ')}`}
          />
        </div>
      </div>

      <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
        {/* Note Input */}
        <div className="mb-6">
          <textarea 
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={isPending}
            placeholder="Add an internal note about this client..." 
            className="w-full bg-surface border-2 border-border rounded-lg p-3.5 text-base text-text font-medium placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50" 
            rows={3} 
          />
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
