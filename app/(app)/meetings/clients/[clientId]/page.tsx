import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getAccessState } from "@/lib/auth/access";
import { getClientById, getOrgMembers } from "@/lib/clients/queries";
import { formatPipelineStage } from "@/lib/clients/format";
import { ClientHeaderActions } from "@/components/clients/ClientHeaderActions";
import { ClientPipelineControls } from "@/components/clients/ClientPipelineControls";
import { ClientFollowUps } from "@/components/clients/ClientFollowUps";
import { ClientNotesArea } from "@/components/clients/ClientNotesArea";
import { BriefcaseIcon, ClockIcon, MeetingIcon, UsersIcon } from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

export const metadata: Metadata = { title: "Client Record — Client CRM" };

export default async function ClientRecordPage(props: { params: Promise<{ clientId: string }> }) {
  const params = await props.params;
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const [clientData, orgMembers] = await Promise.all([
    getClientById(params.clientId),
    getOrgMembers(),
  ]);

  const { client, followUps, notes, activities, meetings } = clientData;

  if (!client) {
    notFound();
  }

  return (
    <div className="max-w-6xl mx-auto pt-4 pb-12 px-4">
      {/* Top Navigation & Actions Bar (Maximizing top vertical space) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/meetings/clients"
          prefetch={true}
          className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border-2 border-border bg-surface px-4 py-2 text-sm font-bold uppercase tracking-wider text-text transition-all hover:bg-surface-raised hover:border-focus"
        >
          <span>&larr;</span>
          <span>Back to Client CRM</span>
        </Link>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center px-3 py-1.5 rounded-[var(--radius-control)] border-2 border-border bg-surface text-xs font-bold uppercase tracking-wider text-text">
            Stage: {formatPipelineStage(client.pipelineStage)}
          </span>
          <ClientHeaderActions clientId={client.id} isArchived={client.isArchived} />
        </div>
      </div>

      {/* Main Lead Overview Card (The 3 Core Cal.com Lead Info Fields) */}
      <div className="mb-6 rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border group relative">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-5 border-b-2 border-border">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-muted mb-1">
              Client Profile
            </div>
            <div className="group flex items-center gap-3">
              <h1 className="text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-text">
                {client.name}
              </h1>
              <ReadAloudButton 
                textToRead={`Client Profile: ${client.name}. Company: ${client.companyName || 'none'}. Email: ${client.email}.`} 
                size={38}
                iconSize={22}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
            <span className="bg-surface px-3 py-1.5 rounded-[var(--radius-control)] border border-border">
              Lead Source: Cal.com Booking
            </span>
            <span className="bg-surface px-3 py-1.5 rounded-[var(--radius-control)] border border-border">
              Created: {new Date(client.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            </span>
          </div>
        </div>

        {/* The 3 Core Information Points from Cal.com Leads */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* 1. Full Name */}
          <div className="flex items-center gap-3.5 rounded-lg border-2 border-border bg-surface p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-card-teams/15 text-card-teams border border-border">
              <UsersIcon />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Full Name
              </div>
              <div className="truncate text-base font-extrabold text-text mt-0.5">
                {client.name}
              </div>
            </div>
          </div>

          {/* 2. Company Name */}
          <div className="flex items-center gap-3.5 rounded-lg border-2 border-border bg-surface p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-card-quotes/15 text-card-quotes border border-border">
              <BriefcaseIcon />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Company Name
              </div>
              <div className="truncate text-base font-extrabold text-text mt-0.5">
                {client.companyName || "No Company Specified"}
              </div>
            </div>
          </div>

          {/* 3. Email Address */}
          <div className="flex items-center gap-3.5 rounded-lg border-2 border-border bg-surface p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-card-meetings/15 text-card-meetings border border-border">
              <span className="text-lg" aria-hidden="true">✉️</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Email Address
              </div>
              <a 
                href={`mailto:${client.email}`}
                className="truncate block text-base font-extrabold text-accent hover:underline mt-0.5"
                title={client.email}
              >
                {client.email}
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Dashboard Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols): Status & Pipeline, Follow-Ups, Internal Notes */}
        <div className="lg:col-span-2 space-y-6">
          <ClientPipelineControls client={client} />
          
          <ClientFollowUps 
            clientId={client.id} 
            followUps={followUps} 
            orgMembers={orgMembers} 
          />

          <ClientNotesArea clientId={client.id} notes={notes} />
        </div>

        {/* Right Column (1 col): Meetings & Activity History */}
        <div className="space-y-6">
          {/* Meetings Card */}
          <section aria-label="Meetings" className="group flex flex-col">
            <div className="flex items-center gap-3 mb-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-meetings/15 text-card-meetings"
              >
                <MeetingIcon />
              </span>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold uppercase tracking-wide text-text">
                  Meetings
                </h2>
                <ReadAloudButton
                  textToRead={`Meetings for ${client.name}. ${meetings.length === 0 ? "No meetings recorded." : meetings.map(m => `${m.title}, status: ${m.status}`).join(". ")}`}
                  size={36}
                  iconSize={20}
                />
              </div>
            </div>

            <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
              {meetings.length === 0 ? (
                <p className="text-base text-muted font-medium">No meetings recorded.</p>
              ) : (
                <div className="space-y-3">
                  {meetings.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 bg-surface rounded-lg border-2 border-border text-sm flex flex-col gap-2"
                    >
                      <div className="font-bold text-text text-base leading-snug">{m.title}</div>
                      <div className="flex justify-between items-center text-xs mt-1">
                        <span className="text-muted font-bold">
                          {new Date(m.starts_at || m.started_at || m.created_at).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                        <span className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-surface-raised border border-border text-text">
                          {m.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Activity History Card */}
          <section aria-label="Activity History" className="group flex flex-col">
            <div className="flex items-center gap-3 mb-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-teams/15 text-card-teams"
              >
                <ClockIcon />
              </span>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold uppercase tracking-wide text-text">
                  Activity History
                </h2>
                <ReadAloudButton
                  textToRead={`Activity history for ${client.name}. ${activities.length === 0 ? "No activity recorded." : `${activities.length} activity items recorded.`}`}
                  size={36}
                  iconSize={20}
                />
              </div>
            </div>

            <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
              {activities.length === 0 ? (
                <p className="text-base text-muted font-medium">No activity recorded.</p>
              ) : (
                <div className="space-y-3">
                  {activities.map((act) => (
                    <div
                      key={act.id}
                      className="p-3.5 bg-surface rounded-lg border-2 border-border text-sm flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-xs mb-0.5">
                        <span className="font-extrabold uppercase tracking-wider text-accent">
                          {act.type.replace(/_/g, " ")}
                        </span>
                        <time className="text-muted font-medium">
                          {new Date(act.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </time>
                      </div>
                      <div className="text-sm font-semibold text-text">
                        {act.authorName ? `${act.authorName} performed action` : "System action"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
