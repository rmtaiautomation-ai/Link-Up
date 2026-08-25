import { getAccessState, ROLE_LABELS } from "@/lib/auth/access";

export default async function HomePage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout already redirected.

  const { viewer, membership } = access;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Signed in as {viewer.fullName ?? viewer.email}
        </h1>
        <p className="text-base text-[var(--color-muted)]">
          Module 1 builds the foundation only. Features arrive in later modules.
        </p>
      </header>

      <dl className="grid gap-px overflow-hidden rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-2">
        <Cell label="Email" value={viewer.email} />
        <Cell label="Role" value={ROLE_LABELS[membership.role]} />
        <Cell label="Organization" value={membership.orgName} />
        <Cell
          label="Permissions"
          value={
            membership.permissions.length > 0
              ? `${membership.permissions.length} granted`
              : "None granted"
          }
        />
      </dl>

      {/*
        Only permissions the viewer actually holds are listed. A capability they do not
        hold is absent entirely rather than shown as unavailable — there is nothing here
        to discover.
      */}
      {membership.permissions.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Your permissions</h2>
          <ul className="flex flex-col gap-2">
            {membership.permissions.map((key) => (
              <li key={key} className="text-base text-[var(--color-muted)]">
                {key}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[var(--color-surface)] px-5 py-4">
      <dt className="text-base text-[var(--color-muted)]">{label}</dt>
      <dd className="mt-1 text-base font-medium break-words">{value}</dd>
    </div>
  );
}
