"use client";

import { useState } from "react";
import { PersonRow, type PersonRowData } from "./PersonRow";

/**
 * The People list plus a simple name/email filter (spec §20 — a local convenience, not
 * the global search system). Client-side because the filter is instant and the full
 * active-member list is small.
 */
export function PeopleDirectory({
  people,
  canChangeRole,
  canSuspend,
  canRemove,
  viewerEmail,
}: {
  people: PersonRowData[];
  canChangeRole: boolean;
  canSuspend: boolean;
  canRemove: boolean;
  viewerEmail: string;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const shown = term
    ? people.filter(
        (p) => (p.name ?? "").toLowerCase().includes(term) || p.email.toLowerCase().includes(term),
      )
    : people;

  return (
    <div className="flex flex-col gap-4">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search people by name or email"
        aria-label="Search people"
        // Chrome writes a caret-color onto text inputs after mount, which the server
        // cannot predict — same as the Module 2 search placeholder note.
        suppressHydrationWarning
        className="min-h-12 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-4 text-base text-text placeholder:text-muted"
      />

      {shown.length === 0 ? (
        <p className="text-base text-muted">
          {term ? "No one matches that search." : "No people to show."}
        </p>
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-panel)] border-[3px] border-border bg-surface shadow-[var(--shadow-card)]">
          {shown.map((person) => (
            <PersonRow
              key={person.memberId}
              person={person}
              canChangeRole={canChangeRole}
              canSuspend={canSuspend}
              canRemove={canRemove}
              isViewer={person.email === viewerEmail}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
