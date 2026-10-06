import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getClients } from "@/lib/clients/queries";
import { MeetingsSectionTabs } from "@/components/meetings/MeetingsSectionTabs";
import { MeetingIcon } from "@/components/icons";
import { ClientsListClient } from "@/components/clients/ClientsListClient";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

export const metadata: Metadata = { title: "Client CRM" };

export default async function ClientsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  // We fetch active clients by default here
  const activeClients = await getClients({ archived: false });

  return (
    <div className="w-full max-w-[1600px] mx-auto py-8 px-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-8">
        <div className="group flex items-center gap-3 text-slate-100">
          <MeetingIcon className="w-8 h-8 text-blue-500" />
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">Client CRM</h1>
            <ReadAloudButton
              textToRead="Client CRM. View and manage client bookings, pipeline stages, and follow-ups."
              size={36}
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
