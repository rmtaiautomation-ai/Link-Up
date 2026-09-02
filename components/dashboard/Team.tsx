import { DashboardCard, EmptyState } from "./DashboardCard";
import { Button } from "@/components/ui/Button";
import { UsersIcon } from "@/components/icons";
import { PRESENCE_LABELS, type TeamMemberSummary } from "@/lib/dashboard/types";

/**
 * Spec §9/§10 — status is DERIVED (presence_for()), never set by hand, and never
 * conveyed by colour alone: the dot is `aria-hidden`, the text label is what actually
 * says "Available"/"In a meeting"/"Away"/"Offline".
 */
const DOT_CLASS: Record<TeamMemberSummary["presence"], string> = {
  available: "bg-success",
  in_a_meeting: "bg-warning",
  away: "bg-border-strong",
  offline: "bg-danger",
};

export function Team({ members }: { members: TeamMemberSummary[] }) {
  return (
    <DashboardCard title="Team" icon={<UsersIcon />}>
      {members.length === 0 ? (
        <EmptyState>You are not on a team yet.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {members.map((member) => (
            <li
              key={member.userId}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border pb-3 last:border-b-0 last:pb-0"
            >
              <span className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT_CLASS[member.presence]}`}
                />
                <span className="flex flex-col">
                  <span className="text-base font-medium">{member.name}</span>
                  <span className="text-base text-muted">{PRESENCE_LABELS[member.presence]}</span>
                </span>
              </span>
              <span className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled
                  aria-label={`Chat with ${member.name} — coming in a later module`}
                >
                  Chat
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled
                  aria-label={`Call ${member.name} — coming in a later module`}
                >
                  Call
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
