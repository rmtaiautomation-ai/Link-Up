import type { Metadata } from "next";
import { signInWithGoogle } from "@/lib/auth/actions";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { GoogleIcon } from "@/components/icons";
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
    <div className="flex min-h-dvh flex-col">
      <div className="flex justify-end px-6 py-4">
        <ThemeToggle />
      </div>

      <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-6 pb-16">
        <header className="flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
          <Logo size={44} />
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Robots Helper</h1>
            <p className="text-lg text-muted">Sign in to continue.</p>
          </div>
        </header>

        {/*
          `polite`, not `alert`: this error arrived with the page rather than in response
          to something the person just did, so it should not interrupt them.
        */}
        {params.error && <Alert live="polite">{params.error}</Alert>}

        <div className="flex flex-col gap-6 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-6 shadow-[var(--shadow-card)] sm:p-8">
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="secondary" full>
              <GoogleIcon />
              Continue with Google
            </Button>
          </form>

          <div className="flex items-center gap-4">
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
            <span className="text-base text-muted">or</span>
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
          </div>

          <LoginForm next={next} />
        </div>

        {/*
          No sign-up link, deliberately. Robots Helper is invitation-only: an account is
          created by an administrator, never by a stranger filling in a form.
        */}
        <p className="text-center text-base text-muted sm:text-left">
          Accounts are created by an administrator. If you need access, ask your team lead.
        </p>
      </main>
    </div>
  );
}
