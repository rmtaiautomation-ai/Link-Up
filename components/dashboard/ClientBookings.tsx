import { DashboardCard, EmptyState } from "./DashboardCard";
import { BriefcaseIcon } from "@/components/icons";
import { formatMeetingTime } from "@/lib/dashboard/format";
import type { ClientBooking } from "@/lib/dashboard/types";

/**
 * Spec §6 — exactly the four approved fields: Client Name, Company Name, Reason,
 * Meeting Time. No phone number, no address — the schema itself has no such columns.
 */
export function ClientBookings({ bookings }: { bookings: ClientBooking[] }) {
  return (
    <DashboardCard title="New Client Bookings" icon={<BriefcaseIcon />}>
      {bookings.length === 0 ? (
        <EmptyState>No new bookings.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {bookings.map((booking) => (
            <li
              key={booking.id}
              className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
            >
              <span className="text-base font-medium">{booking.clientName}</span>
              <span className="text-base text-muted">
                {[booking.companyName, booking.reason, formatMeetingTime(booking.meetingTime)]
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
