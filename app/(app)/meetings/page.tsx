import type { Metadata, Route } from "next";
import Link from "next/link";
import { getAccessState } from "@/lib/auth/access";
import { getActiveMeetings, getUpcomingClientMeetings } from "@/lib/meetings/queries";
import { createClient } from "@/lib/supabase/server";
import { MeetingIcon, UsersIcon } from "@/components/icons";
import { StartMeetingButton } from "./StartMeetingButton";
import { ClientMeetingCard } from "./ClientMeetingCard";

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
    <div className="max-w-4xl mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3 text-slate-100">
          <MeetingIcon className="w-8 h-8 text-blue-500" />
          <h1 className="text-2xl font-semibold tracking-tight">Meetings</h1>
        </div>
        <StartMeetingButton />
      </div>

      {activeMeetings.length > 0 && (
        <div className="mb-12">
          <h2 className="text-xl font-medium text-slate-200 mb-4">Internal Meetings</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {activeMeetings.map((m) => (
              <div
                key={m.id}
                className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-800/80 transition-colors flex flex-col justify-between"
              >
                <div>
                  <h3 className="font-medium text-slate-200">{m.title}</h3>
                  <p className="text-sm text-slate-400 mt-1 capitalize">
                    {m.meetingType.replace("_", " ")}
                  </p>
                  {m.hostName && (
                    <p className="text-sm text-slate-500 mt-2">
                      Started by {m.hostName}
                    </p>
                  )}
                </div>
                <div className="mt-6 flex justify-end">
                  <Link
                    href={`/meetings/${m.id}` as Route}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
                  >
                    Join Meeting
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {clientMeetings.length > 0 && (
        <div className="mb-12">
          <h2 className="text-xl font-medium text-slate-200 mb-4">Upcoming Client Meetings</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {clientMeetings.map((m) => (
              <ClientMeetingCard
                key={m.id}
                meeting={m}
                isAdmin={isAdmin}
                teams={orgTeams}
              />
            ))}
          </div>
        </div>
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
