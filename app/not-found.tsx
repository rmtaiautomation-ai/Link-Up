import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-lg text-[var(--color-muted)]">
        That page does not exist, or you do not have access to it.
      </p>
      <Link
        href="/"
        className="text-base font-medium text-[var(--color-accent)] underline underline-offset-4"
      >
        Back to Robots Helper
      </Link>
    </main>
  );
}
