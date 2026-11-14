"use client";

import { useState } from "react";
import { archiveClient, restoreClient } from "@/lib/clients/actions";
import { ArchiveIcon } from "@/components/icons";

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
      className={`inline-flex shrink-0 whitespace-nowrap items-center gap-2 rounded-[var(--radius-control)] border-2 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-50 cursor-pointer ${
        isArchived
          ? "border-success bg-surface text-success hover:bg-success hover:text-white"
          : "border-border bg-surface text-muted hover:border-danger hover:text-danger hover:bg-surface-raised"
      }`}
      title={isArchived ? "Restore this client to active CRM" : "Archive this client"}
    >
      <ArchiveIcon className="w-4 h-4 shrink-0" />
      <span>{isPending ? "Processing..." : isArchived ? "Restore Client" : "Archive Client"}</span>
    </button>
  );
}
