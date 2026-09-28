"use client";

import type { Client, PipelineStage } from "@/lib/clients/types";
import { formatPipelineStage } from "@/lib/clients/format";
import { useRouter } from "next/navigation";
import type { Route } from "next";

const STAGES: PipelineStage[] = [
  "new_booking",
  "meeting_scheduled",
  "meeting_completed",
  "follow_up",
  "proposal",
  "won",
  "lost"
];

// Vibrant colors mimicking monday.com/CRM pipelines
const STAGE_COLORS: Record<PipelineStage, string> = {
  new_booking: "bg-blue-600 text-white",
  meeting_scheduled: "bg-indigo-500 text-white",
  meeting_completed: "bg-purple-500 text-white",
  follow_up: "bg-fuchsia-500 text-white",
  proposal: "bg-pink-500 text-white",
  won: "bg-emerald-500 text-white",
  lost: "bg-slate-700 text-slate-300",
};

export function PipelineView({ clients }: { clients: Client[] }) {
  const router = useRouter();

  const clientsByStage = STAGES.reduce((acc, stage) => {
    acc[stage] = clients.filter((c) => c.pipelineStage === stage);
    return acc;
  }, {} as Record<PipelineStage, Client[]>);

  return (
    <div className="flex overflow-x-auto pb-8 gap-3 snap-x scrollbar scrollbar-thumb-[var(--color-border)] scrollbar-track-slate-900/50">
      {STAGES.map((stage, index) => {
        const columnClients = clientsByStage[stage];
        const isFirst = index === 0;
        const isLast = index === STAGES.length - 1;
        const colorClass = STAGE_COLORS[stage];

        return (
          <div key={stage} className="min-w-[320px] flex-shrink-0 flex flex-col gap-4 snap-start">
            
            {/* Chevron Arrow Header */}
            <div 
              className={`h-12 flex items-center justify-between font-bold text-sm uppercase tracking-wider ${colorClass} ${
                isFirst ? 'pl-4 pr-6 rounded-l-xl' : isLast ? 'pl-8 pr-4 rounded-r-xl' : 'pl-8 pr-6'
              }`}
              style={{
                clipPath: isFirst 
                  ? "polygon(0% 0%, calc(100% - 16px) 0%, 100% 50%, calc(100% - 16px) 100%, 0% 100%)" 
                  : isLast 
                    ? "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 16px 50%)" 
                    : "polygon(0% 0%, calc(100% - 16px) 0%, 100% 50%, calc(100% - 16px) 100%, 0% 100%, 16px 50%)"
              }}
            >
              <span>{formatPipelineStage(stage)} / {columnClients.length}</span>
            </div>

            {/* Column Body / Cards Container */}
            <div className="flex-1 bg-slate-900/40 rounded-xl border border-slate-800 p-3 min-h-[600px] flex flex-col gap-3">
              {columnClients.map(client => (
                <div 
                  key={client.id}
                  onClick={() => router.push(`/meetings/clients/${client.id}` as Route)}
                  className="bg-surface-raised border-[3px] border-border rounded-[var(--radius-panel)] p-4 shadow-[var(--shadow-card)] cursor-pointer hover:border-focus transition-colors flex flex-col gap-2"
                >
                  <div className="font-bold text-text text-lg tracking-tight truncate">{client.name}</div>
                  
                  <div className="flex items-center gap-1.5 text-sm font-medium text-muted truncate">
                    <span aria-hidden="true">🏢</span>
                    <span>{client.companyName || "No Company Info"}</span>
                  </div>
                  
                  <div className="mt-2 pt-3 border-t border-border flex items-center justify-between">
                    <span className="text-[11px] text-muted font-bold uppercase tracking-wider bg-surface px-2 py-1 rounded-[var(--radius-control)] border border-border truncate max-w-[140px]">
                      {client.responsibleTeamName || "Unassigned"}
                    </span>
                    <span className="text-xs text-muted font-medium bg-slate-900/50 px-2 py-1 rounded">
                      {new Date(client.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>

          </div>
        );
      })}
    </div>
  );
}
