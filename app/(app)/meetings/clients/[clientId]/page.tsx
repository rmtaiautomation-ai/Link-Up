import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getAccessState } from "@/lib/auth/access";
import { getClientById, getOrgMembers } from "@/lib/clients/queries";
import { ClientFollowUps } from "@/components/clients/ClientFollowUps";
import { ClientNotesArea } from "@/components/clients/ClientNotesArea";
import { ClientHeaderActions } from "@/components/clients/ClientHeaderActions";
import { ArrowLeftIcon, ClockIcon, MeetingIcon } from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { CompanyResearchPanel } from "@/components/clients/CompanyResearchPanel";
import { getCompanyResearch } from "@/lib/baserow/actions";
import { ClientCompanyProfile, ClientProfileOverview } from "@/components/clients/ClientProfileOverview";

export const metadata: Metadata = { title: "Client Record — Client CRM" };

export default async function ClientRecordPage(props: { params: Promise<{ clientId: string }> }) {
  const params = await props.params;
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const [clientData, orgMembers, companyResearch] = await Promise.all([
    getClientById(params.clientId),
    getOrgMembers(),
    getCompanyResearch(params.clientId),
  ]);

  const { client, followUps, notes, activities, meetings } = clientData;

  if (!client) notFound();

  return (
    <div className="min-w-0 max-w-6xl mx-auto pt-2 sm:pt-4 pb-12 px-4">
      <header className="mb-6 rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col gap-4 border-b border-border pb-5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Link
              href="/meetings/clients"
              prefetch={true}
              aria-label="Back to Client CRM"
              title="Back to Client CRM"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] border-2 border-border bg-surface text-text transition-all hover:border-focus hover:bg-surface-raised group/back"
            >
              <ArrowLeftIcon className="h-5 w-5 transition-transform group-hover/back:-translate-x-0.5" />
            </Link>
            <div className="min-w-0">
              <div className="mb-0.5 text-xs font-bold uppercase tracking-widest text-muted">Client Profile</div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="min-w-0 max-w-full [overflow-wrap:anywhere] text-3xl font-extrabold uppercase tracking-wide text-text sm:text-4xl">
                  {client.name}
                </h1>
                <ReadAloudButton
                  textToRead={`Client Profile: ${client.name}. Company: ${client.companyName || "none"}. Email: ${client.email}.`}
                  iconSize={22}
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
            <span className="rounded-[var(--radius-control)] border border-border bg-surface px-3 py-1.5">Lead Source: Cal.com Booking</span>
            <span className="rounded-[var(--radius-control)] border border-border bg-surface px-3 py-1.5">
              Created: {new Date(client.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            </span>
            <ClientHeaderActions clientId={client.id} isArchived={client.isArchived} />
          </div>
        </div>
      </header>

      <div className="space-y-6">
        <ClientProfileOverview client={client} research={companyResearch} />

        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
          <ClientCompanyProfile research={companyResearch} />
          <ClientNotesArea clientId={client.id} notes={notes} />
        </div>

        {companyResearch && (
          <details className="rounded-[var(--radius-panel)] border-2 border-border bg-surface-raised p-4 sm:p-5">
            <summary className="cursor-pointer text-base font-bold text-text">Company research tools and linked records</summary>
            <div className="mt-5">
              <CompanyResearchPanel clientId={client.id} view={companyResearch} />
            </div>
          </details>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <ClientFollowUps clientId={client.id} followUps={followUps} orgMembers={orgMembers} />
        </div>

        <div className="space-y-6">
          <section aria-label="Meetings" className="group flex flex-col">
            <div className="mb-3 flex items-center gap-3">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-meetings/15 text-card-meetings">
                <MeetingIcon />
              </span>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold uppercase tracking-wide text-text">Meetings</h2>
                <ReadAloudButton
                  textToRead={`Meetings for ${client.name}. ${meetings.length === 0 ? "No meetings recorded." : meetings.map((m) => `${m.title}, status: ${m.status}`).join(". ")}`}
                  iconSize={20}
                />
              </div>
            </div>

            <div className="rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-6 shadow-[var(--shadow-card)]">
              {meetings.length === 0 ? (
                <p className="text-base font-medium text-muted">No meetings recorded.</p>
              ) : (
                <div className="space-y-3">
                  {meetings.map((meeting) => (
                    <div key={meeting.id} className="flex flex-col gap-2 rounded-lg border-2 border-border bg-surface p-4 text-sm">
                      <div className="text-base font-bold leading-snug text-text">{meeting.title}</div>
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span className="font-bold text-muted">
                          {new Date(meeting.starts_at || meeting.started_at || meeting.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                        <span className="rounded-md border border-border bg-surface-raised px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-text">{meeting.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section aria-label="Activity History" className="group flex flex-col">
            <div className="mb-3 flex items-center gap-3">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-teams/15 text-card-teams">
                <ClockIcon />
              </span>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold uppercase tracking-wide text-text">Activity History</h2>
                <ReadAloudButton
                  textToRead={`Activity history for ${client.name}. ${activities.length === 0 ? "No activity recorded." : `${activities.length} activity items recorded.`}`}
                  iconSize={20}
                />
              </div>
            </div>

            <div className="rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-6 shadow-[var(--shadow-card)]">
              {activities.length === 0 ? (
                <p className="text-base font-medium text-muted">No activity recorded.</p>
              ) : (
                <div className="space-y-3">
                  {activities.map((activity) => (
                    <div key={activity.id} className="flex flex-col gap-1 rounded-lg border-2 border-border bg-surface p-3.5 text-sm">
                      <div className="mb-0.5 flex items-center justify-between text-xs">
                        <span className="font-extrabold uppercase tracking-wider text-accent">{activity.type.replace(/_/g, " ")}</span>
                        <time className="font-medium text-muted">{new Date(activity.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>
                      </div>
                      <div className="text-sm font-semibold text-text">{activity.authorName ? `${activity.authorName} performed action` : "System action"}</div>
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
