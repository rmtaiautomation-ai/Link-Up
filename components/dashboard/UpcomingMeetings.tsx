import { DashboardCard, EmptyState } from "./DashboardCard";
import { MeetingIcon } from "@/components/icons";
import { formatMeetingTime } from "@/lib/dashboard/format";
import type { UpcomingMeeting } from "@/lib/dashboard/types";

/** Spec §5 — the caller's own upcoming meetings only. No Cal.com, no Jitsi yet. */
export function UpcomingMeetings({ meetings }: { meetings: UpcomingMeeting[] }) {
  return (
    <DashboardCard
      title="Upcoming Meetings"
      icon={<MeetingIcon />}
      action={{ href: "/meetings", label: "View Meetings" }}
    >
      {meetings.length === 0 ? (
        <EmptyState>No upcoming meetings.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {meetings.map((meeting) => (
            <li
              key={meeting.id}
              className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
            >
              <span className="text-base font-medium">{meeting.clientName ?? meeting.title}</span>
              <span className="text-base text-muted">
                {[meeting.companyName, formatMeetingTime(meeting.startsAt), meeting.purpose]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
