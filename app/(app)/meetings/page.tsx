import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { ComingSoon } from "@/components/ComingSoon";
import { MeetingIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Meetings" };

/**
 * Placeholder route — the target of the Dashboard's "View Meetings" action and of
 * Start Meeting (spec §5/§12). Cal.com scheduling and the Jitsi audio session are
 * later modules; nothing here starts either.
 */
export default async function MeetingsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  return (
    <ComingSoon
      title="Meetings"
      description="Cal.com scheduling and Robots Helper's audio meetings arrive in a later module."
      icon={<MeetingIcon />}
    />
  );
}
