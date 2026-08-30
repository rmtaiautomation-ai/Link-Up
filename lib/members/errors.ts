import type { PostgrestError } from "@supabase/supabase-js";

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Turns a database rejection into something safe to show the person who caused it.
 *
 * A denial from one of our own triggers (enforce_member_column_permissions,
 * protect_primary_admin) is authored by us — its text is exactly "Changing role
 * requires the members.change_role permission," nothing more — and is raised with
 * SQLSTATE 42501 (insufficient_privilege), same as everywhere else in this schema. That
 * is safe to show verbatim; it is the whole reason those messages were written in plain
 * language in the first place.
 *
 * Anything else — a constraint violation, a network error, a bug — is NOT ours to show.
 * Module 1's own app/error.tsx makes exactly this call for the same reason: an
 * unexpected database error can carry table names, constraint names, or query shapes
 * that nobody looking at a Members page has any business seeing. It is logged
 * server-side instead, where it is actually useful.
 */
export function describeActionError(error: PostgrestError | null, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "42501") return error.message;

  console.error("[members] unexpected database error:", error);
  return fallback;
}
