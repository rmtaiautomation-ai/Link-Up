import { createClient } from "@/lib/supabase/server";
import type { AttentionItem } from "./types";

const ATTENTION_CAP = 5;
const MEETING_SOON_MINUTES = 30;
const BOOKING_RECENT_HOURS = 24;

/**
 * Smart Overview (spec §4) — deliberately simple, per the spec's own instruction not
 * to build "a complicated AI prioritization system" here. Three plain rules, each a
 * small query against a table the other Dashboard sections already read:
 *
 *   1. a meeting the caller is in starting within 30 minutes
 *   2. a client booking created in the last 24 hours, not yet acknowledged
 *   3. a follow-up the caller owns, not completed, due today or overdue
 *
 * Sorted soonest-first and capped at 5. An empty array is not a failure state — it is
 * what makes "You're all caught up" correct rather than a fallback string.
 */
export async function getNeedsAttention(orgId: string, userId: string): Promise<AttentionItem[]> {
  const supabase = await createClient();
  const now = new Date();
  const soonCutoff = new Date(now.getTime() + MEETING_SOON_MINUTES * 60_000);
  const recentCutoff = new Date(now.getTime() - BOOKING_RECENT_HOURS * 60 * 60_000);
  const today = now.toISOString().slice(0, 10);

  const [meetingsSoon, newBookings, overdueFollowUps] = await Promise.all([
    supabase
      .from("meeting_participants")
      .select("meetings!inner(id, title, client_name, starts_at, cancelled_at)")
      .eq("user_id", userId)
      .is("meetings.cancelled_at", null)
      .gt("meetings.starts_at", now.toISOString())
      .lte("meetings.starts_at", soonCutoff.toISOString()),

    supabase
      .from("client_bookings")
      .select("id, client_name, company_name, created_at")
      .eq("org_id", orgId)
      .is("acknowledged_at", null)
      .gte("created_at", recentCutoff.toISOString()),

    supabase
      .from("client_follow_ups")
      .select("id, title, due_date, clients!inner(name, org_id)")
      .eq("clients.org_id", orgId)
      .eq("assigned_to_id", userId)
      .in("status", ["not_started", "in_progress"])
      .lte("due_date", today),
  ]);

  const items: AttentionItem[] = [];

  for (const row of meetingsSoon.data ?? []) {
    const m = row.meetings as unknown as { id: string; client_name: string | null; starts_at: string };
    items.push({
      kind: "meeting_soon",
      id: m.id,
      label: m.client_name ? `Meeting with ${m.client_name} soon` : "Meeting starting soon",
      sortAt: m.starts_at,
    });
  }

  for (const row of newBookings.data ?? []) {
    items.push({
      kind: "new_booking",
      id: row.id,
      label: `New client booking — ${row.client_name}`,
      sortAt: row.created_at,
    });
  }

  for (const r of overdueFollowUps.data ?? []) {
    const row = r as any;
    let clientName = "Client";
    if (row.clients) {
      clientName = Array.isArray(row.clients) ? row.clients[0]?.name : row.clients.name;
    }
    items.push({
      kind: "follow_up_due",
      id: row.id,
      label: `${row.title} — ${clientName || "Client"}`,
      sortAt: row.due_date ?? today,
    });
  }

  items.sort((a, b) => new Date(a.sortAt).getTime() - new Date(b.sortAt).getTime());
  return items.slice(0, ATTENTION_CAP);
}
