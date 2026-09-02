import { createClient } from "@/lib/supabase/server";

/**
 * Records that the caller is here right now — the only input presence_for() (see
 * migration 20260902000100) needs to tell "Available" apart from "Away"/"Offline".
 * Nobody sets their own status (spec §10); this is the one write that makes the
 * derivation possible at all, and it says nothing except "I loaded the Dashboard".
 *
 * Column-scoped by grant, same as the rest of profiles: authenticated may write
 * full_name/avatar_url/last_seen_at on their OWN row and nothing else (migration
 * 20260825000400). A failure here is not worth surfacing to the user — worst case,
 * their presence reads one tick staler than it should.
 */
export async function touchLastSeen(userId: string): Promise<void> {
  const supabase = await createClient();
  await supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
}
