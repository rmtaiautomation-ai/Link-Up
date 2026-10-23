import type { ActionResult } from "@/lib/members/errors";
import type { RoomInfo } from "./types";
import { openPendingMeetingTab } from "./pending-tab";

/** Outgoing feedback appears in the click handler, before any server work. */
export async function openOutgoingCall(
  calleeName: string,
  create: () => Promise<ActionResult & { data?: RoomInfo }>,
  returnTo: string,
) {
  const tab = openPendingMeetingTab({ calleeName });
  try {
    const result = await create();
    if (!result.ok || !result.data) {
      tab?.close();
      return { ok: false as const, error: result.ok ? "Could not start this call." : result.error };
    }
    const url = `/meetings/${result.data.meetingId}?outgoing=1&returnTo=${encodeURIComponent(returnTo)}`;
    if (tab && !tab.closed) tab.location.href = url;
    else window.open(url, "_blank");
    return { ok: true as const };
  } catch {
    tab?.close();
    return { ok: false as const, error: "Could not start this call. Check your connection and try again." };
  }
}
