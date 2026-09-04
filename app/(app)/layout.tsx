import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { NavDrawer } from "@/components/NavDrawer";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic cookie
 * check. This is the authoritative one: it asks the database whether the caller is an
 * active member, and RLS is what answers.
 *
 * The only shared chrome is the nav drawer (components/NavDrawer.tsx): a slim handle
 * pinned to the left edge of every page, `fixed` so it sits above the content rather than
 * pushing it — the page never loses width to it, closed or open. The brand mark, Home and
 * the four card destinations, the theme toggle, and Settings all live inside it.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await getAccessState();

  if (access.kind === "signed-out") redirect("/login");
  if (access.kind === "no-membership") redirect("/no-access");
  if (access.kind === "pending-invitation") redirect("/pending");
  if (access.kind === "account-disabled") redirect("/account-disabled");

  return (
    <div className="flex min-h-dvh flex-col">
      <NavDrawer />

      <main id="main" className="mx-auto w-full max-w-4xl flex-1 px-6 pt-10 pb-10">
        {children}
      </main>

      <footer className="border-t border-border px-6 py-6">
        <p className="mx-auto w-full max-w-4xl text-base text-muted">Robots Helper</p>
      </footer>
    </div>
  );
}
