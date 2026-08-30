"use client";

import { AlertIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/Logo";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-16"
    >
      <Logo size={28} />
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-danger bg-danger-bg text-danger">
        <AlertIcon />
      </span>
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-lg">This page could not be loaded.</p>
        {/*
          The underlying error is deliberately not rendered. It can carry query shapes,
          table names, or identifiers that nobody looking at this screen should see.
        */}
        <p className="text-base text-muted">
          Try again. If it keeps happening, tell an administrator what you were doing.
        </p>
      </div>
      <Button type="button" onClick={reset} className="self-start">
        Try again
      </Button>
    </main>
  );
}
