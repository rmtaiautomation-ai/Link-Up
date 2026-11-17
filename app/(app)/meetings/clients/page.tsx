import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getClients } from "@/lib/clients/queries";
import { MeetingsSectionTabs } from "@/components/meetings/MeetingsSectionTabs";
import { ClientsListClient } from "@/components/clients/ClientsListClient";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

export const metadata: Metadata = { title: "Client CRM" };

export default async function ClientsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  // We fetch active clients by default here
  const activeClients = await getClients({ archived: false });

  return (
    <div className="w-full max-w-[1400px] mx-auto py-8 px-4 sm:px-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="group flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <svg
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
            </svg>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Client CRM</h1>
            <ReadAloudButton
              textToRead="Client CRM. View and manage client bookings, pipeline stages, and follow-ups."
              iconSize={20}
            />
          </div>
        </div>
        <MeetingsSectionTabs active="clients" />
      </div>

      <ClientsListClient initialClients={activeClients} />
    </div>
  );
}
