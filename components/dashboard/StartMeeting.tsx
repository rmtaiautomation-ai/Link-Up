import Link from "next/link";
import { DashboardCard } from "./DashboardCard";
import { PhoneIcon } from "@/components/icons";

/**
 * Spec §12/§13 — the prominent action, but only the UI and route for now: no Jitsi
 * session starts here. Audio-first, deliberately: no camera button, no video toggle,
 * no video preview, no video grid, no video settings anywhere on this control.
 */
export function StartMeeting() {
  return (
    <DashboardCard title="Start Meeting" icon={<PhoneIcon />}>
      <p className="text-base text-muted">Start an internal Robots Helper audio meeting.</p>
      <Link
        href="/meetings"
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-5 text-base font-semibold text-accent-fg hover:bg-accent-hover"
      >
        <PhoneIcon />
        Start Meeting
      </Link>
    </DashboardCard>
  );
}
