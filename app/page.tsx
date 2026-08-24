const phases = [
  { id: 0, name: "Separation & setup", state: "done" },
  { id: 1, name: "App skeleton", state: "current" },
  { id: 2, name: "Database first", state: "todo" },
  { id: 3, name: "Security proofs", state: "todo" },
  { id: 4, name: "Auth wiring", state: "todo" },
  { id: 5, name: "Interface", state: "todo" },
  { id: 6, name: "Responsive & theme", state: "todo" },
  { id: 7, name: "Full checklist run", state: "todo" },
] as const;

const stateLabel: Record<(typeof phases)[number]["state"], string> = {
  done: "Complete",
  current: "In progress",
  todo: "Not started",
};

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center gap-8 px-6 py-16">
      <header className="flex flex-col gap-3">
        <p className="text-base font-medium text-[var(--color-accent)]">Module 1 · Foundation</p>
        <h1 className="text-3xl font-semibold tracking-tight">Robots Helper</h1>
        <p className="text-lg text-[var(--color-muted)]">
          Application skeleton. No authentication, database, or features are wired up yet — each
          arrives in its own phase, tested before the next one starts.
        </p>
      </header>

      <section
        aria-labelledby="build-progress"
        className="rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
      >
        <h2 id="build-progress" className="text-xl font-semibold">
          Build progress
        </h2>
        <ol className="mt-4 flex flex-col divide-y divide-[var(--color-border)]">
          {phases.map((phase) => (
            <li key={phase.id} className="flex items-baseline justify-between gap-4 py-3">
              <span className={phase.state === "todo" ? "text-[var(--color-muted)]" : undefined}>
                <span className="text-[var(--color-muted)]">Phase {phase.id} · </span>
                {phase.name}
              </span>
              <span
                className={
                  phase.state === "done"
                    ? "shrink-0 text-[var(--color-success)]"
                    : phase.state === "current"
                      ? "shrink-0 text-[var(--color-accent)]"
                      : "shrink-0 text-[var(--color-muted)]"
                }
              >
                {stateLabel[phase.state]}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
