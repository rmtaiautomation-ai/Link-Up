"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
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

export function ClientPipelineControls({
  client,
  variant = "card",
}: {
  client: Client;
  variant?: "card" | "inline";
}) {
  return (
    <PipelineEditor
      key={`${client.id}:${client.pipelineStage}:${client.outcome}`}
      client={client}
      variant={variant}
    />
  );
}

function PipelineEditor({
  client,
  variant,
}: {
  client: Client;
  variant: "card" | "inline";
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const pending = useRef(false);
  const [stage, setStage] = useState(client.pipelineStage);
  const [outcome, setOutcome] = useState(client.outcome);
  const [error, setError] = useState<string | null>(null);

  const save = async (newStage: PipelineStage, newOutcome: ClientOutcome | null) => {
    if (pending.current) return;
    pending.current = true;
    setIsPending(true);
    setError(null);
    try {
      const result = await updateClientStatus(client.id, newStage, newOutcome);
      if (!result.ok) { setError(result.error); return; }
      setStage(result.pipelineStage);
      setOutcome(result.outcome);
      router.refresh();
    } catch { setError("Could not save the client stage. Please try again."); }
    finally { pending.current = false; setIsPending(false); }
  };

  const handleStageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    void save(e.target.value as PipelineStage, outcome);
  };
  const handleOutcomeChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newOutcome = e.target.value === "" ? null : (e.target.value as ClientOutcome);
    await save(stage, newOutcome);
  };

  if (variant === "inline") {
    const stageLabel = STAGES.find((s) => s.value === stage)?.label || stage;
    const outcomeLabel = OUTCOMES.find((o) => o.value === (outcome || ""))?.label || "None";

    return (
      <>
        <div className="group flex min-w-0 items-center justify-between gap-3 rounded-[var(--radius-control)] border-2 border-border bg-surface px-4 py-3 transition-colors hover:border-focus/60">
          <div className="min-w-0 flex-1">
            <label htmlFor="client-pipeline-stage" className="block text-xs font-bold uppercase tracking-wider text-muted">
              Pipeline Stage
            </label>
            <div className="mt-1">
              <select
                id="client-pipeline-stage"
                aria-label="Pipeline Stage"
                disabled={isPending}
                value={stage}
                onChange={handleStageChange}
                className="w-full rounded-[var(--radius-control)] border-2 border-border bg-surface-raised px-3 py-1.5 text-sm font-bold text-text transition-colors focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 cursor-pointer"
              >
                {STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <ReadAloudButton textToRead={`Pipeline Stage: ${stageLabel}`} iconSize={18} />
        </div>

        <div className="group flex min-w-0 items-center justify-between gap-3 rounded-[var(--radius-control)] border-2 border-border bg-surface px-4 py-3 transition-colors hover:border-focus/60">
          <div className="min-w-0 flex-1">
            <label htmlFor="client-pipeline-outcome" className="block text-xs font-bold uppercase tracking-wider text-muted">
              Client Outcome
            </label>
            <div className="mt-1">
              <select
                id="client-pipeline-outcome"
                aria-label="Client Outcome"
                disabled={isPending}
                value={outcome || ""}
                onChange={handleOutcomeChange}
                className="w-full rounded-[var(--radius-control)] border-2 border-border bg-surface-raised px-3 py-1.5 text-sm font-bold text-text transition-colors focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 cursor-pointer"
              >
                {OUTCOMES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <ReadAloudButton textToRead={`Client Outcome: ${outcomeLabel}`} iconSize={18} />
        </div>

        {(isPending || error) && (
          <div className="pt-1 text-xs font-semibold">
            {isPending && <p role="status" className="text-muted">Saving client status...</p>}
            {error && <p role="alert" className="text-danger">{error}</p>}
          </div>
        )}
      </>
    );
  }

  return (
    <section aria-label="Status and Pipeline" className="group flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-quotes/15 text-card-quotes"
          >
            <QuoteIcon />
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold uppercase tracking-wide text-text">
              Status & Pipeline
            </h2>
            <ReadAloudButton
              textToRead={`Status and Pipeline. Current stage: ${STAGES.find(s => s.value === stage)?.label || stage}. Outcome: ${OUTCOMES.find(o => o.value === outcome)?.label || 'None'}.`}
            />
          </div>
        </div>

        <ClientHeaderActions clientId={client.id} isArchived={client.isArchived} />
      </div>

      <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="client-pipeline-stage" className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
              Pipeline Stage
            </label>
            <select id="client-pipeline-stage"
              disabled={isPending}
              value={stage}
              onChange={handleStageChange}
              className="w-full bg-surface border-2 border-border px-4 py-3 rounded-[var(--radius-control)] text-text font-bold text-base focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 transition-colors cursor-pointer"
            >
              {STAGES.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="client-pipeline-outcome" className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
              Client Outcome
            </label>
            <select id="client-pipeline-outcome"
              disabled={isPending}
              value={outcome || ""}
              onChange={handleOutcomeChange}
              className="w-full bg-surface border-2 border-border px-4 py-3 rounded-[var(--radius-control)] text-text font-bold text-base focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 transition-colors cursor-pointer"
            >
              {OUTCOMES.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>
        {isPending && <p role="status" className="mt-4 text-base text-muted">Saving client status...</p>}
        {error && <p role="alert" className="mt-4 text-base text-danger">{error}</p>}
      </div>
    </section>
  );
}
