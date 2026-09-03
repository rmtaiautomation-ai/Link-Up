import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic cookie
 * check. This is the authoritative one: it asks the database whether the caller is an
 * active member, and RLS is what answers.
 *
 * There is deliberately no header or navigation bar here any more. The home page (`/`)
 * is a plain grid of cards, and every other screen carries its own "Home" link back.
 * Account details, the theme toggle and Sign out moved to `/settings`.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await getAccessState();

  if (access.kind === "signed-out") redirect("/login");
  if (access.kind === "no-membership") redirect("/no-access");
  if (access.kind === "pending-invitation") redirect("/pending");
  if (access.kind === "account-disabled") redirect("/account-disabled");

  return (
    <div className="flex min-h-dvh flex-col">
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        {children}
      </main>

      <footer className="border-t border-border px-6 py-6">
        <p className="mx-auto w-full max-w-5xl text-base text-muted">Robots Helper</p>
      </footer>
    </div>
  );
}
