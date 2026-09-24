import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getAccessState } from "@/lib/auth/access";
import { getClientById, getOrgMembers } from "@/lib/clients/queries";
import { ClientHeaderActions } from "@/components/clients/ClientHeaderActions";
import { ClientPipelineControls } from "@/components/clients/ClientPipelineControls";
import { ClientFollowUps } from "@/components/clients/ClientFollowUps";
import { ClientNotesArea } from "@/components/clients/ClientNotesArea";

export const metadata: Metadata = { title: "Client Record" };

export default async function ClientRecordPage(props: { params: Promise<{ clientId: string }> }) {
  const params = await props.params;
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const [clientData, orgMembers] = await Promise.all([
    getClientById(params.clientId),
    getOrgMembers()
  ]);

  const { client, followUps, notes, activities, meetings } = clientData;

  if (!client) {
    notFound();
  }

  return (
    <div className="max-w-6xl mx-auto py-8 px-4">
      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <Link href="/meetings/clients" className="text-sm text-blue-400 hover:text-blue-300 mb-2 inline-flex items-center">
            &larr; Back to Clients
          </Link>
          <h1 className="text-3xl font-bold text-slate-100 mt-2">{client.name}</h1>
          <div className="flex flex-wrap items-center gap-3 mt-3 text-sm text-slate-300">
            {client.companyName && (
              <span className="flex items-center gap-1.5"><span aria-hidden="true" className="text-slate-500">🏢</span> {client.companyName}</span>
            )}
            <span className="flex items-center gap-1.5"><span aria-hidden="true" className="text-slate-500">📧</span> {client.email}</span>
            {client.phone && (
              <span className="flex items-center gap-1.5"><span aria-hidden="true" className="text-slate-500">📞</span> {client.phone}</span>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <ClientHeaderActions clientId={client.id} isArchived={client.isArchived} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          <ClientPipelineControls client={client} />
          
          <ClientFollowUps 
            clientId={client.id} 
            followUps={followUps} 
            orgMembers={orgMembers} 
          />

          <ClientNotesArea clientId={client.id} notes={notes} />
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Meetings */}
          <div className="bg-slate-900/50 rounded-xl p-6 border border-slate-800">
            <h2 className="text-lg font-semibold text-slate-200 mb-4">Meetings</h2>
            {meetings.length === 0 ? (
              <p className="text-slate-500 text-sm">No meetings.</p>
            ) : (
              <div className="space-y-3">
                {meetings.map(m => (
                  <div key={m.id} className="p-3 bg-slate-800/50 rounded-lg border border-slate-700 text-sm">
                    <div className="font-medium text-slate-200">{m.title}</div>
                    <div className="flex justify-between items-center mt-2">
                      <span className="text-xs text-slate-500">{new Date(m.starts_at || m.started_at || m.created_at).toLocaleDateString()}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-300">{m.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity */}
          <div className="bg-slate-900/50 rounded-xl p-6 border border-slate-800">
            <h2 className="text-lg font-semibold text-slate-200 mb-4">Activity History</h2>
            <div className="space-y-4 relative before:absolute before:inset-0 before:ml-2 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-800 before:to-transparent">
              {activities.length === 0 ? (
                <p className="text-slate-500 text-sm">No activity recorded.</p>
              ) : (
                activities.map(act => (
                  <div key={act.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                    <div className="flex items-center justify-center w-4 h-4 rounded-full border border-slate-700 bg-slate-800 shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 shadow" />
                    <div className="w-[calc(100%-2.5rem)] md:w-[calc(50%-1.5rem)] p-3 rounded-lg bg-slate-800/30 border border-slate-800/60 shadow-sm">
                      <div className="flex items-center justify-between mb-1 text-xs">
                        <span className="font-medium text-slate-400">{act.type.replace(/_/g, " ").toUpperCase()}</span>
                        <time className="text-slate-500">{new Date(act.createdAt).toLocaleDateString()}</time>
                      </div>
                      <div className="text-sm text-slate-300">{act.authorName ? `${act.authorName} performed action` : 'System action'}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
