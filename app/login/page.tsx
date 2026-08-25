import type { Metadata } from "next";
import { signInWithGoogle } from "@/lib/auth/actions";
import { Button } from "@/components/Button";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = params.next?.startsWith("/") && !params.next.startsWith("//") ? params.next : "/";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Robots Helper</h1>
        <p className="text-base text-[var(--color-muted)]">Sign in to continue.</p>
      </header>

      {params.error && (
        <p
          role="alert"
          className="rounded-[var(--radius-control)] border border-[var(--color-danger)] bg-[var(--color-danger-bg)] px-4 py-3 text-base text-[var(--color-danger)]"
        >
          {params.error}
        </p>
      )}

      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <Button type="submit" variant="secondary">
          Continue with Google
        </Button>
      </form>

      <div className="flex items-center gap-4" aria-hidden="true">
        <span className="h-px flex-1 bg-[var(--color-border)]" />
        <span className="text-base text-[var(--color-muted)]">or</span>
        <span className="h-px flex-1 bg-[var(--color-border)]" />
      </div>

      <LoginForm next={next} />

      {/*
        No sign-up link. Robots Helper is invitation-only: an account is created by an
        administrator, not by a stranger filling in a form.
      */}
      <p className="text-base text-[var(--color-muted)]">
        Accounts are created by an administrator. If you need access, ask your team lead.
      </p>
    </main>
  );
}
