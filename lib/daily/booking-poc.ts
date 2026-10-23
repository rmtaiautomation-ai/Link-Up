import "server-only";
import { DailyError } from "./api";
import { dailyBackendSelected, ensureDailyRoom, reconcileDailyRoom, type DailyDb } from "./rooms";

// Compatibility entry point: all HTTP now uses the shared private-room backend.
export class DailyBookingError extends Error {
  constructor(public readonly code: string) {
    super("Daily room provisioning is incomplete; retry the booking delivery.");
  }
}

export async function provisionDailyBookingPoc(db: DailyDb, orgId: string, meetingId: string, bookingUid: string) {
  if (!dailyBackendSelected(orgId, meetingId) && (!process.env.DAILY_BOOKING_POC_UID?.trim() || process.env.DAILY_BOOKING_POC_UID.trim() !== bookingUid ||
      process.env.DAILY_BOOKING_POC_ORG_ID?.trim() !== orgId)) return null;
  try {
    const room = await ensureDailyRoom(db, orgId, meetingId);
    return { status: "ready" as const, roomName: room.room_name };
  } catch (error) {
    if (error instanceof DailyError && error.code === "unavailable") return { status: "unavailable" as const };
    throw new DailyBookingError(error instanceof DailyError ? error.code : "database");
  }
}

export async function reconcileDailyBooking(db: DailyDb, orgId: string, meetingId: string) {
  const exact = dailyBackendSelected(orgId, meetingId);
  const selector = process.env.DAILY_BOOKING_POC_ORG_ID?.trim() === orgId ? process.env.DAILY_BOOKING_POC_UID?.trim() : undefined;
  if (!exact && !selector) return null;
  try { return await reconcileDailyRoom(db, orgId, meetingId, exact ? null : selector!); }
  catch (error) { throw new DailyBookingError(error instanceof DailyError ? error.code : "database"); }
}
