import type { Metadata } from "next";
import Link from "next/link";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { bookingEmailSetupStatus } from "@/lib/booking-email/config";

export const metadata: Metadata = { title: "Booking email delivery" };
const labels: Record<string, string> = { pending: "Queued", processing: "Sending", retry: "Retry scheduled",
  accepted: "Accepted by email service", delivered: "Delivered to mail server", delayed: "Delivery delayed",
  bounced: "Bounced", complained: "Reported as spam", failed: "Failed", skipped: "Skipped", review: "Needs review" };
function time(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  return new Date(value).toLocaleString("en", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
}

export default async function BookingEmailsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;
  if (!["primary_admin", "administrator"].includes(access.membership.role)) {
    return <p className="p-6 text-base text-danger">Only administrators can view booking email delivery.</p>;
  }
  const setup = bookingEmailSetupStatus(access.membership.orgId);
  const db = await createClient();
  const { data, error } = await db.from("booking_email_jobs")
    .select("id, kind, status, due_at, sent_at, attempts, last_error, created_at, meetings(title)")
    .eq("org_id", access.membership.orgId).order("created_at", { ascending: false }).limit(50);
  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-12">
    <Link href="/settings/integrations" className="inline-flex min-h-11 items-center text-base text-accent">← Integrations</Link>
    <h1 className="text-2xl font-bold">Booking email delivery</h1>
    <p className="text-base">Sending mode: <strong>{setup.mode}</strong>. {setup.message}</p>
    <p className="text-base text-muted">Times below use Asia/Manila. Provider acceptance means the email was submitted; delivery events confirm receipt by the mail server.</p>
    {error ? <p role="alert" className="text-base text-danger">Email job storage is unavailable. Complete the booking email database setup.</p> :
      !data?.length ? <p className="text-base">No booking email jobs recorded yet.</p> :
        <div className="overflow-x-auto"><table className="w-full text-left text-base">
          <caption className="sr-only">Latest 50 booking email jobs for your organization</caption>
          <thead><tr>{["Appointment", "Email", "Status", "Scheduled", "Submitted", "Attempts"].map(label =>
            <th key={label} scope="col" className="border-b border-border px-3 py-3">{label}</th>)}</tr></thead>
          <tbody>{data.map(row => {
            const meeting = row.meetings as unknown as { title: string } | null;
            return <tr key={row.id}>
              <td className="border-b border-border px-3 py-4">{meeting?.title ?? "Appointment"}</td>
              <td className="border-b border-border px-3 py-4">{row.kind === "updated" ? "Updated details" : "Booking details"}</td>
              <td className="border-b border-border px-3 py-4">{labels[row.status] ?? row.status}
                {row.last_error && <p className="mt-1 text-base text-muted">{row.last_error}</p>}</td>
              <td className="border-b border-border px-3 py-4">{time(row.due_at)}</td>
              <td className="border-b border-border px-3 py-4">{time(row.sent_at)}</td>
              <td className="border-b border-border px-3 py-4">{row.attempts}</td>
            </tr>;
          })}</tbody>
        </table></div>}
  </div>;
}
