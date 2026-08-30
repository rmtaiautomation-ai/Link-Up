import Link from "next/link";
import { AlertIcon } from "@/components/icons";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-16"
    >
      <Logo size={28} />
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border-strong bg-surface text-muted">
        <AlertIcon />
      </span>
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="text-lg">That page does not exist.</p>
        <p className="text-base text-muted">
          It may have been moved, or you may not have access to it.
        </p>
      </div>
      <Link
        href="/"
        className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-border-strong px-5 text-base font-medium hover:bg-surface"
      >
        Back to Robots Helper
      </Link>
    </main>
  );
}
