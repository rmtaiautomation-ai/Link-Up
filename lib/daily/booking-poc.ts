import "server-only";
import { DailyError } from "./api";
import { dailyBackendSelected, dailyRpc, reconcileDailyRoom, type DailyDb } from "./rooms";
import { dailyInternalMeetingsEnabled } from "./selection";

// Compatibility entry point: all HTTP now uses the shared private-room backend.
export class DailyBookingError extends Error {
  constructor(public readonly code: string) {
    super("Daily room provisioning is incomplete; retry the booking delivery.");
  }
}

export async function provisionDailyBookingPoc(db: DailyDb, orgId: string, meetingId: string, bookingUid: string) {
  const explicit = dailyBackendSelected(orgId, meetingId) || (process.env.DAILY_BOOKING_POC_UID?.trim() === bookingUid && process.env.DAILY_BOOKING_POC_ORG_ID?.trim() === orgId);
  const normal = dailyInternalMeetingsEnabled(orgId);
  if (!normal && !explicit) return null;
  try {
    // Replayed legacy creates cannot switch old appointments. A failed initial
    // reservation is still eligible on retry by the persisted rollout boundary.
    if (!explicit && await dailyRpc(db, "daily_client_booking_eligible", {p_org_id:orgId,p_meeting_id:meetingId}) !== true) return null;
    // Always reconcile current state: a stale create replay after cancellation or
    // rescheduling must not restore an obsolete room or allocate another client.
    return await reconcileDailyRoom(db, orgId, meetingId);
  } catch (error) {
    if (error instanceof DailyError && error.code === "unavailable") return { status: "unavailable" as const };
    throw new DailyBookingError(error instanceof DailyError ? error.code : "database");
  }
}

export async function reconcileDailyBooking(db: DailyDb, orgId: string, meetingId: string) {
  const exact = dailyBackendSelected(orgId, meetingId);
  const selector = process.env.DAILY_BOOKING_POC_ORG_ID?.trim() === orgId ? process.env.DAILY_BOOKING_POC_UID?.trim() : undefined;
  const normal = dailyInternalMeetingsEnabled(orgId);
  if (!exact && !selector && !normal) return null;
  try {
    let chosen = exact ? null : selector ?? null;
    if (normal && !exact) {
      const state = await dailyRpc(db, "read_daily_lifecycle_state", { p_org_id: orgId, p_meeting_id: meetingId, p_booking_selector: null });
      // Do not migrate a legacy active appointment as a side effect of a change.
      if (state.outcome !== "selected" || state.roomStatus == null) {
        if (!selector) return null;
      } else chosen = null;
    }
    return await reconcileDailyRoom(db, orgId, meetingId, chosen);
  }
  catch (error) { throw new DailyBookingError(error instanceof DailyError ? error.code : "database"); }
}
