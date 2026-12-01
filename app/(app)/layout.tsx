import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { TopNav } from "@/components/TopNav";
import { AppMain } from "@/components/AppMain";
import { getPendingCalls } from "@/lib/meetings/queries";
import { IncomingCallBanner } from "@/components/meetings/IncomingCallBanner";
import { IncomingMessageToast } from "@/components/IncomingMessageToast";
import { DesktopCallAlertPrompt } from "@/components/pwa/DesktopCallAlertPrompt";
import { NativeAndroidBridge } from "@/components/pwa/NativeAndroidBridge";
import { ReadAloudProvider } from "@/components/accessibility/ReadAloud";
import { canUseReadAloud } from "@/lib/auth/permissions";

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

  const pendingCalls = await getPendingCalls();

  const canReadAloud = canUseReadAloud(access.membership);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-bg">
      <ReadAloudProvider canReadAloud={canReadAloud}>
        <NativeAndroidBridge />
        <IncomingCallBanner viewerId={access.viewer.userId} initialCalls={pendingCalls} />
        <IncomingMessageToast viewerId={access.viewer.userId} />
        <TopNav viewer={access.viewer} />
        <DesktopCallAlertPrompt />
        <AppMain>{children}</AppMain>
      </ReadAloudProvider>
    </div>
  );
}
