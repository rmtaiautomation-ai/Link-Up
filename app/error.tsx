"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      {/*
        The underlying error is deliberately not rendered: it can carry query shapes,
        table names, or identifiers that a signed-out visitor has no business seeing.
      */}
      <p className="text-lg text-[var(--color-muted)]">
        The page could not be loaded. Try again, and tell an administrator if it keeps
        happening.
      </p>
      <button
        type="button"
        onClick={reset}
        className="self-start rounded-[var(--radius-control)] border border-[var(--color-border-strong)] px-4 py-3 text-base font-medium hover:bg-[var(--color-surface)]"
      >
        Try again
      </button>
    </main>
  );
}
