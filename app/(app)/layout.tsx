import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { TopNav } from "@/components/TopNav";
import { AppFooter } from "@/components/AppFooter";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic cookie
 * check. This is the authoritative one: it asks the database whether the caller is an
 * active member, and RLS is what answers.
 *
 * The only shared chrome is the top bar (components/TopNav.tsx): the brand mark, the
 * theme toggle, and Settings, all grouped on the left — no nav links. It is `fixed` and
 * auto-hides on scroll down, so `main` reserves its 64px height as static top padding
 * (`pt-24`) rather than the bar taking real space in flow — content never jumps when it
 * shows or hides.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await getAccessState();

  if (access.kind === "signed-out") redirect("/login");
  if (access.kind === "no-membership") redirect("/no-access");
  if (access.kind === "pending-invitation") redirect("/pending");
  if (access.kind === "account-disabled") redirect("/account-disabled");

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-chat-app-bg">
      <TopNav viewer={access.viewer} />

      <main id="main" className="flex flex-1 min-w-0 flex-col overflow-y-auto pt-24">
        {children}
        <AppFooter />
      </main>
    </div>
  );
}
