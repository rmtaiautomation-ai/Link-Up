"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Route } from "next";
import type { Client, PipelineStage } from "@/lib/clients/types";
import { formatPipelineStage } from "@/lib/clients/format";
import { fetchClientsAction } from "@/lib/clients/fetchActions";
import { PipelineView } from "./PipelineView";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

export function ClientsListClient({ initialClients }: { initialClients: Client[] }) {
  const router = useRouter();
  const [archivedClients, setArchivedClients] = useState<Client[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived">("active");
  const [stageFilter, setStageFilter] = useState<PipelineStage | "all">("all");
  const [view, setView] = useState<"pipeline" | "list">("pipeline");
  const [isLoading, setIsLoading] = useState(false);
  // Active results are server props, so a refreshed board cannot retain an old
  // copy in local state after a profile's stage changes.
  const clients = statusFilter === "active" ? initialClients : archivedClients;

  const handleStatusChange = async (newStatus: "active" | "archived") => {
    setStatusFilter(newStatus);
    setIsLoading(true);
    try {
      if (newStatus === "archived") setArchivedClients(await fetchClientsAction(true));
      else router.refresh();
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      // Search
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesEmail = c.email.toLowerCase().includes(q);
        const matchesCompany = c.companyName?.toLowerCase().includes(q) ?? false;
        if (!matchesName && !matchesEmail && !matchesCompany) return false;
      }
      
      // Stage
      if (stageFilter !== "all" && c.pipelineStage !== stageFilter) {
        return false;
      }

      return true;
    });
  }, [clients, searchQuery, stageFilter]);

  return (
    <div className="space-y-6">
      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center bg-slate-900/50 p-4 rounded-xl border border-slate-800">
        
        <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
          {/* View Toggle */}
          <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
            <button
              onClick={() => setView("pipeline")}
              className={`px-4 py-2 text-base font-semibold rounded-md transition-colors ${
                view === "pipeline" ? "bg-slate-700 text-white shadow-sm" : "text-slate-300 hover:text-white"
              }`}
            >
              📊 Pipeline
            </button>
            <button
              onClick={() => setView("list")}
              className={`px-4 py-2 text-base font-semibold rounded-md transition-colors ${
                view === "list" ? "bg-slate-700 text-white shadow-sm" : "text-slate-300 hover:text-white"
              }`}
            >
              📋 List
            </button>
          </div>

          <input
            type="text"
            placeholder="Search clients..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full sm:w-64 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-base text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap gap-4 items-center">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as any)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-base font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Stages</option>
            <option value="new_booking">New Booking</option>
            <option value="meeting_scheduled">Meeting Scheduled</option>
            <option value="meeting_completed">Meeting Completed</option>
            <option value="follow_up">Follow-Up</option>
            <option value="proposal">Proposal</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
          </select>

          <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
            <button
              onClick={() => handleStatusChange("active")}
              className={`px-4 py-2 text-base font-semibold rounded-md transition-colors ${
                statusFilter === "active" ? "bg-slate-700 text-white shadow-sm" : "text-slate-300 hover:text-white"
              }`}
            >
              Active
            </button>
            <button
              onClick={() => handleStatusChange("archived")}
              className={`px-4 py-2 text-base font-semibold rounded-md transition-colors ${
                statusFilter === "archived" ? "bg-slate-700 text-white shadow-sm" : "text-slate-300 hover:text-white"
              }`}
            >
              Archived
            </button>
          </div>
        </div>
      </div>

      {/* List / Pipeline View */}
      {view === "pipeline" ? (
        <PipelineView clients={filteredClients} />
      ) : (
        <div className="flex flex-col gap-6">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center min-h-[16rem] rounded-[var(--radius-panel)] border-[6px] border-dashed border-border bg-surface text-muted text-lg font-medium">
              Loading clients...
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[16rem] rounded-[var(--radius-panel)] border-[6px] border-dashed border-border bg-surface text-muted text-lg font-medium">
              No {statusFilter} clients found.
            </div>
          ) : (
            filteredClients.map((client) => (
              <Link
                key={client.id}
                href={`/meetings/clients/${client.id}` as Route}
                className="p-6 rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised shadow-[var(--shadow-card)] hover:border-focus transition-all duration-200 block group"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  {/* Left: Avatar & Name/Email */}
                  <div className="flex items-center gap-4 min-w-[260px]">
                    <div className="w-12 h-12 rounded-xl bg-blue-600/20 border-2 border-blue-500/40 flex items-center justify-center text-blue-400 font-bold text-xl shrink-0 group-hover:scale-105 transition-transform">
                      {client.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <div className="font-bold text-text text-xl tracking-tight group-hover:text-focus transition-colors">
                          {client.name}
                        </div>
                        <ReadAloudButton
                          textToRead={`Client: ${client.name}. Email: ${client.email}. Company: ${client.companyName || "No Company Info"}. Stage: ${formatPipelineStage(client.pipelineStage)}. Team: ${client.responsibleTeamName || "Unassigned"}.`}
                          iconSize={20}
                          className="shrink-0"
                        />
                      </div>
                      <div className="text-sm text-muted">{client.email}</div>
                    </div>
                  </div>

                  {/* Middle / Right: Details */}
                  <div className="flex items-center gap-6 sm:gap-10 flex-wrap">
                    <div>
                      <div className="text-xs uppercase tracking-wider font-semibold text-muted mb-1">Company</div>
                      <div className="text-base text-text font-medium flex items-center gap-1.5">
                        <span aria-hidden="true">🏢</span>
                        <span>{client.companyName || "No Company Info"}</span>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs uppercase tracking-wider font-semibold text-muted mb-1">Stage</div>
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-600/20 text-blue-400 border border-blue-500/30">
                        {formatPipelineStage(client.pipelineStage)}
                      </span>
                    </div>

                    <div>
                      <div className="text-xs uppercase tracking-wider font-semibold text-muted mb-1">Team</div>
                      <span className="inline-flex items-center px-3 py-1 rounded-[var(--radius-control)] text-xs font-semibold text-muted bg-surface border border-border">
                        {client.responsibleTeamName || "Unassigned"}
                      </span>
                    </div>

                    <div>
                      <div className="text-xs uppercase tracking-wider font-semibold text-muted mb-1">Date</div>
                      <span className="text-sm text-muted font-medium">
                        {new Date(client.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}
