"use client";

import { useState } from "react";
import type { Client, PipelineStage, ClientOutcome } from "@/lib/clients/types";
import { updateClientStatus } from "@/lib/clients/actions";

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
    <div className="bg-slate-900/50 rounded-xl p-6 border border-slate-800">
      <h2 className="text-lg font-semibold text-slate-200 mb-4">Status & Pipeline</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Pipeline Stage</label>
          <select 
            disabled={isPending}
            value={client.pipelineStage} 
            onChange={handleStageChange}
            className="w-full bg-slate-800 px-4 py-2.5 rounded-lg border border-slate-700 text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          >
            {STAGES.map(s => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Client Outcome</label>
          <select 
            disabled={isPending}
            value={client.outcome || ""} 
            onChange={handleOutcomeChange}
            className="w-full bg-slate-800 px-4 py-2.5 rounded-lg border border-slate-700 text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          >
            {OUTCOMES.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
