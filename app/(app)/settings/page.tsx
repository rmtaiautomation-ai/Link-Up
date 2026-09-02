import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { ComingSoon } from "@/components/ComingSoon";
import { SettingsIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Settings" };

/**
 * Placeholder route — spec §2 names Settings as one of the five approved nav items
 * but only requires it to be a placeholder in Module 2. No settings controls exist
 * here; Members and Teams management will likely live under this section once it is
 * specified in its own module (see MODULE-2-PLAN.md §1.1).
 */
export default async function SettingsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  return (
    <ComingSoon
      title="Settings"
      description="Organization, member, and team settings arrive in a later module."
      icon={<SettingsIcon />}
    />
  );
}
