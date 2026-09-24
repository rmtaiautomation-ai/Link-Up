"use client";

import { useState } from "react";
import type { ClientNote } from "@/lib/clients/types";
import { addClientNote } from "@/lib/clients/actions";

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
    <div className="bg-slate-900/50 rounded-xl p-6 border border-slate-800">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-slate-200">Internal Notes</h2>
      </div>
      
      {/* Note Input */}
      <div className="mb-4">
        <textarea 
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isPending}
          placeholder="Add an internal note..." 
          className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50" 
          rows={3} 
        />
        <div className="flex justify-end mt-2">
          <button 
            onClick={handlePost}
            disabled={isPending || !text.trim()}
            className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50"
          >
            {isPending ? "Posting..." : "Post Note"}
          </button>
        </div>
      </div>
      
      <div className="space-y-4">
        {notes.length === 0 ? (
          <p className="text-slate-500 text-sm">No notes yet.</p>
        ) : (
          notes.map(note => (
            <div key={note.id} className="pb-4 border-b border-slate-800/60 last:border-0 last:pb-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-slate-300">{note.authorName || "Unknown"}</span>
                <span className="text-xs text-slate-500">{new Date(note.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-sm text-slate-400 whitespace-pre-wrap">{note.text}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
