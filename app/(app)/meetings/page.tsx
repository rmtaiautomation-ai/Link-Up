import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getActiveMeetings, getUpcomingClientMeetings } from "@/lib/meetings/queries";
import { createClient } from "@/lib/supabase/server";
import { MeetingIcon } from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

import { ClientMeetingList } from "./ClientMeetingList";
import { InternalMeetingList } from "@/components/meetings/InternalMeetingList";
import { MeetingsSectionTabs } from "@/components/meetings/MeetingsSectionTabs";
import { MeetingsLiveUpdates } from "@/components/meetings/MeetingsLiveUpdates";

export const metadata: Metadata = { title: "Meetings" };

export default async function MeetingsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const [activeMeetings, clientMeetings] = await Promise.all([
    getActiveMeetings(),
    getUpcomingClientMeetings(),
  ]);

  const isAdmin = access.membership.role === "primary_admin" || access.membership.role === "administrator";
  let orgTeams: { id: string; name: string }[] = [];
  if (isAdmin) {
    const supabase = await createClient();
    const { data: teams } = await supabase
      .from("teams")
      .select("id, name")
      .eq("org_id", access.membership.orgId)
      .order("name", { ascending: true });
    if (teams) orgTeams = teams;
  }

  return (
    <div className="max-w-6xl mx-auto py-8 px-4">
      <MeetingsLiveUpdates orgId={access.membership.orgId} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-8">
        <div className="group flex items-center gap-3 text-slate-100">
          <MeetingIcon className="w-8 h-8 text-blue-500" />
          <h1 className="text-2xl font-semibold tracking-tight">Meetings</h1>
          <ReadAloudButton textToRead={
            activeMeetings.length + clientMeetings.length === 0
              ? "Meetings. There are no active or upcoming meetings."
              : `Meetings. ${activeMeetings.length} internal meetings and ${clientMeetings.length} client meetings.`
          } iconSize={20} />
        </div>
        <MeetingsSectionTabs active="meetings" />
      </div>

      {clientMeetings.length > 0 && (
        <ClientMeetingList
          clientMeetings={clientMeetings}
          isAdmin={isAdmin}
          teams={orgTeams}
        />
      )}

      {activeMeetings.length > 0 && (
        <InternalMeetingList meetings={activeMeetings} />
      )}

      {activeMeetings.length === 0 && clientMeetings.length === 0 && (
        <div className="text-center py-20 px-6 rounded-2xl border border-slate-800 bg-slate-900/50">
          <MeetingIcon className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h2 className="text-lg font-medium text-slate-300">No active or upcoming meetings</h2>
          <p className="text-slate-500 mt-2 max-w-md mx-auto">
            There are no meetings happening right now.
          </p>
        </div>
      )}
    </div>
  );
}
