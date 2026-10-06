"use client";

import { useState } from "react";
import type { Client, PipelineStage, ClientOutcome } from "@/lib/clients/types";
import { updateClientStatus } from "@/lib/clients/actions";
import { QuoteIcon } from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { ClientHeaderActions } from "@/components/clients/ClientHeaderActions";

const STAGES: { value: PipelineStage; label: string }[] = [
  { value: "new_booking", label: "New Booking" },
  { value: "meeting_scheduled", label: "Meeting Scheduled" },
  { value: "meeting_completed", label: "Meeting Completed" },
  { value: "follow_up", label: "Follow-Up" },
  { value: "proposal", label: "Proposal" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
];

const OUTCOMES: { value: ClientOutcome | ""; label: string }[] = [
  { value: "", label: "— None —" },
  { value: "interested", label: "Interested" },
  { value: "proposal_needed", label: "Proposal / Quote Needed" },
  { value: "proposal_sent", label: "Proposal Sent" },
  { value: "follow_up_needed", label: "Follow-Up Needed" },
  { value: "another_meeting", label: "Another Meeting" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
  { value: "not_a_fit", label: "Not a Fit" },
];

export function ClientPipelineControls({ client }: { client: Client }) {
  const [isPending, setIsPending] = useState(false);

  const handleStageChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStage = e.target.value as PipelineStage;
    setIsPending(true);
    await updateClientStatus(client.id, newStage, client.outcome);
    setIsPending(false);
  };

  const handleOutcomeChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newOutcome = e.target.value === "" ? null : (e.target.value as ClientOutcome);
    setIsPending(true);
    await updateClientStatus(client.id, client.pipelineStage, newOutcome);
    setIsPending(false);
  };

  return (
    <section aria-label="Status and Pipeline" className="group flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-quotes/15 text-card-quotes"
          >
            <QuoteIcon />
          </span>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold uppercase tracking-wide text-text">
              Status & Pipeline
            </h2>
            <ReadAloudButton
              textToRead={`Status and Pipeline. Current stage: ${STAGES.find(s => s.value === client.pipelineStage)?.label || client.pipelineStage}. Outcome: ${OUTCOMES.find(o => o.value === client.outcome)?.label || 'None'}.`}
              size={36}
            />
          </div>
        </div>

        <ClientHeaderActions clientId={client.id} isArchived={client.isArchived} />
      </div>

      <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
              Pipeline Stage
            </label>
            <select 
              disabled={isPending}
              value={client.pipelineStage} 
              onChange={handleStageChange}
              className="w-full bg-surface border-2 border-border px-4 py-3 rounded-[var(--radius-control)] text-text font-bold text-base focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 transition-colors cursor-pointer"
            >
              {STAGES.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
              Client Outcome
            </label>
            <select 
              disabled={isPending}
              value={client.outcome || ""} 
              onChange={handleOutcomeChange}
              className="w-full bg-surface border-2 border-border px-4 py-3 rounded-[var(--radius-control)] text-text font-bold text-base focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 transition-colors cursor-pointer"
            >
              {OUTCOMES.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
