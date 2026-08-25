import { signOut } from "@/lib/auth/actions";

/**
 * The shared shape for every "you cannot proceed" screen.
 *
 * Each one says what happened, what it means, and what to do next. A dead end with no
 * explanation is what makes people file support tickets.
 */
export function StatusScreen({
  title,
  message,
  detail,
}: {
  title: string;
  message: string;
  detail?: string;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-lg text-[var(--color-text)]">{message}</p>
      {detail && <p className="text-base text-[var(--color-muted)]">{detail}</p>}

      <form action={signOut}>
        <button
          type="submit"
          className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] px-4 py-3 text-base font-medium hover:bg-[var(--color-surface)]"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}
