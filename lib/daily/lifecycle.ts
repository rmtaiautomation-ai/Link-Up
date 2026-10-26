import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { dailyBackendSelected, dailyRpc, reconcileDailyRoom, retireDailyRoom, type DailyDb } from "./rooms";
import { DailyError } from "./api";
import { dailyInternalMeetingsEnabled, dailyMemberMeetingSelected, dailyQaCallWorkIds } from "./selection";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Called only after the server action's management check and end CAS. */
export async function closeSelectedDailyMeeting(orgId: string, meetingId: string) {
  try {
    // Avoid constructing service access for an entirely disabled selection.
    if (!dailyBackendSelected(orgId, meetingId) && !dailyInternalMeetingsEnabled(orgId) && !process.env.DAILY_QA_CALL_USER_IDS?.trim()) return { ok: true as const };
    const db = createAdminClient();
    if (!await dailyMemberMeetingSelected(db, orgId, meetingId)) return { ok: true as const };
    await retireDailyRoom(db, orgId, meetingId);
    return { ok: true as const };
  } catch {
    // Terminal state blocks fresh tokens; the worker or an authorized retry
    // resumes durable retirement without repeating chat/notification side effects.
    return { ok: false as const, error: "The meeting is ended in the app, but audio service closure is still pending. Please retry End meeting." };
  }
}

/** Bounded worker: never enumerates arbitrary provider rooms or business history. */
export async function runDailyLifecycleWorker(db: DailyDb) {
  const orgId = process.env.DAILY_BACKEND_ORG_ID?.trim() || process.env.DAILY_BOOKING_POC_ORG_ID?.trim();
  let ids = (process.env.DAILY_BACKEND_MEETING_IDS ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (orgId && ids.length && ids.some(id => !dailyBackendSelected(orgId, id))) throw new DailyError("configuration");
  const internal = orgId && dailyInternalMeetingsEnabled(orgId);
  if (orgId && !internal) ids = [...new Set([...ids, ...await dailyQaCallWorkIds(db as DailyDb & Pick<SupabaseClient, "from">, orgId)])];
  const selector = process.env.DAILY_BOOKING_POC_UID?.trim();
  if (orgId && selector && process.env.DAILY_BOOKING_POC_ORG_ID?.trim() === orgId) {
    const selected = z.array(z.uuid()).max(1).parse(await dailyRpc(db, "resolve_daily_booking_selection", {
      p_org_id: orgId, p_booking_selector: selector,
    }));
    ids = [...new Set([...ids, ...selected])];
  }
  if (!orgId || (!ids.length && !internal)) return { checked: 0, retired: 0, pending: 0 };
  if (!z.uuid().safeParse(orgId).success || ids.length > 20 || ids.some(id => !z.uuid().safeParse(id).success)) throw new DailyError("configuration");
  const explicit = !ids.length ? [] : z.array(z.uuid()).max(3).refine(values => values.every(id => ids.includes(id))).parse(await dailyRpc(db, "list_daily_lifecycle_work", {
    p_org_id: orgId, p_meeting_ids: [...new Set(ids)],
  }));
  const internalIds = !internal ? [] : z.array(z.uuid()).max(3).parse(await dailyRpc(db, "list_daily_internal_lifecycle_work", {p_org_id:orgId}));
  const clientIds = !internal ? [] : z.array(z.uuid()).max(3).parse(await dailyRpc(db, "list_daily_client_lifecycle_work", {p_org_id:orgId}));
  // Explicit targets are primarily the client booking QA scope, kept separate.
  const interleaved = Array.from({length:3}, (_,i) => [clientIds[i],internalIds[i],explicit[i]]).flat().filter((id):id is string=>Boolean(id));
  const candidates = [...new Set(interleaved)].slice(0,3);
  const counts = { checked: candidates.length, retired: 0, pending: 0 };
  // At most three selected resources; API operations retain their 8s timeouts.
  await Promise.all(candidates.map(async meetingId => {
    try {
      const result = await reconcileDailyRoom(db, orgId, meetingId);
      if (result?.status === "retired") counts.retired++;
    } catch { counts.pending++; }
  }));
  return counts;
}
