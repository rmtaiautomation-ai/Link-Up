"use client";

import { useState } from "react";
import { archiveClient, restoreClient } from "@/lib/clients/actions";

export function ClientHeaderActions({ clientId, isArchived }: { clientId: string; isArchived: boolean }) {
  const [isPending, setIsPending] = useState(false);

  const handleAction = async () => {
    if (!isArchived) {
      if (!confirm("Archive this client? The client and all history will be preserved and can be restored later.")) return;
    }
    
    setIsPending(true);
    try {
      if (isArchived) {
        await restoreClient(clientId);
      } else {
        await archiveClient(clientId);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update client status");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <button 
      onClick={handleAction}
      disabled={isPending}
      className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-lg text-sm transition-colors border border-slate-700 disabled:opacity-50"
    >
      {isPending ? "Processing..." : isArchived ? "Restore Client" : "Archive Client"}
    </button>
  );
}
