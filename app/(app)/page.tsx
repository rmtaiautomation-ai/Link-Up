import { getAccessState, ROLE_LABELS } from "@/lib/auth/access";

export default async function HomePage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { viewer, membership } = access;

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {viewer.fullName ? `Welcome, ${viewer.fullName.split(" ")[0]}` : "Welcome"}
        </h1>
        <p className="text-lg text-muted">
          You are signed in to {membership.orgName}. Module 1 builds the foundation only —
          chat, meetings, and the dashboard arrive in later modules.
        </p>
      </header>

      <section aria-labelledby="account" className="flex flex-col gap-4">
        <h2 id="account" className="text-xl font-semibold">
          Your account
        </h2>
        <dl className="grid gap-px overflow-hidden rounded-[var(--radius-panel)] border border-border bg-border shadow-[var(--shadow-card)] sm:grid-cols-2">
          <Cell label="Name" value={viewer.fullName ?? "Not set"} />
          <Cell label="Email" value={viewer.email} />
          <Cell label="Role" value={ROLE_LABELS[membership.role]} />
          <Cell label="Organization" value={membership.orgName} />
        </dl>
      </section>

      {/*
        Only permissions the viewer actually holds are listed. A capability they do not
        hold is absent entirely rather than shown as unavailable — there is no greyed-out
        control here, and nothing to discover.
      */}
      <section aria-labelledby="permissions" className="flex flex-col gap-4">
        <h2 id="permissions" className="text-xl font-semibold">
          Your permissions
        </h2>
        <div className="rounded-[var(--radius-panel)] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
          {membership.permissions.length === 0 ? (
            <p className="text-base text-muted">
              You have no additional permissions. Ask an administrator if you need more.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {membership.permissions.map((key) => (
                <li
                  key={key}
                  className="rounded-full border border-border-strong bg-surface-raised px-3 py-1 text-base text-muted"
                >
                  {key}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="text-base text-muted">{label}</dt>
      <dd className="mt-1 text-base font-medium break-words">{value}</dd>
    </div>
  );
}
