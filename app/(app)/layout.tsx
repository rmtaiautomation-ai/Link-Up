import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { TopNav } from "@/components/TopNav";
import { AppMain } from "@/components/AppMain";
import { getPendingCalls } from "@/lib/meetings/queries";
import { IncomingCallBanner } from "@/components/meetings/IncomingCallBanner";
import { IncomingMessageToast } from "@/components/IncomingMessageToast";
import { ReadAloudProvider } from "@/components/accessibility/ReadAloud";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic cookie
 * check. This is the authoritative one: it asks the database whether the caller is an
 * active member, and RLS is what answers.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await getAccessState();

  if (access.kind === "signed-out") redirect("/login");
  if (access.kind === "no-membership") redirect("/no-access");
  if (access.kind === "pending-invitation") redirect("/pending");
  if (access.kind === "account-disabled") redirect("/account-disabled");
  if (access.kind === "mfa-required") redirect("/mfa-setup");
  if (access.kind === "mfa-challenge") redirect("/mfa-challenge");

  const pendingCalls = await getPendingCalls();

  const canReadAloud =
    access.kind === "allowed" &&
    (access.membership.role === "primary_admin" ||
      access.viewer.email === "robotshelper@gmail.com" ||
      access.viewer.email === "mike.robotshelper@gmail.com" ||
      access.membership.permissions.includes("accessibility.read_aloud"));

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-bg">
      <IncomingCallBanner viewerId={access.viewer.userId} initialCalls={pendingCalls} />
      <IncomingMessageToast viewerId={access.viewer.userId} />
      <TopNav viewer={access.viewer} />
      <ReadAloudProvider canReadAloud={canReadAloud}>
        <AppMain>{children}</AppMain>
      </ReadAloudProvider>
    </div>
  );
}
