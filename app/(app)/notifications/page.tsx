import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { ComingSoon } from "@/components/ComingSoon";
import { BellIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Notifications" };

/**
 * Placeholder route — the target of the Dashboard's Notifications card. The full
 * notification engine (delivery, push, fan-out) is a later module (spec §11/§20).
 */
export default async function NotificationsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  return (
    <ComingSoon
      title="Notifications"
      description="The full notification engine arrives in a later module."
      icon={<BellIcon />}
    />
  );
}
