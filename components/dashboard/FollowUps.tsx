import { DashboardCard, EmptyState } from "./DashboardCard";
import { CheckCircleIcon } from "@/components/icons";
import { formatDueDate } from "@/lib/dashboard/format";
import type { FollowUp } from "@/lib/dashboard/types";

/** Spec §8 — the most important active follow-ups, not every historical one. */
export function FollowUps({ followUps }: { followUps: FollowUp[] }) {
  return (
    <DashboardCard title="Active Client Follow-Ups" icon={<CheckCircleIcon />}>
      {followUps.length === 0 ? (
        <EmptyState>No active follow-ups.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {followUps.map((followUp) => (
            <li
              key={followUp.id}
              className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-b-0 last:pb-0"
            >
              <span className="flex flex-col">
                <span className="text-base font-medium">{followUp.companyName ?? followUp.clientName}</span>
                <span className="text-base text-muted">{followUp.label}</span>
              </span>
              <span className="text-base text-muted">{formatDueDate(followUp.dueOn)}</span>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
