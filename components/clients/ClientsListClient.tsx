"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Client, PipelineStage } from "@/lib/clients/types";
import { formatPipelineStage } from "@/lib/clients/format";
import { fetchClientsAction } from "@/lib/clients/fetchActions";
import { PipelineView } from "./PipelineView";

export function ClientsListClient({ initialClients }: { initialClients: Client[] }) {
  const router = useRouter();
  const [clients, setClients] = useState<Client[]>(initialClients);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived">("active");
  const [stageFilter, setStageFilter] = useState<PipelineStage | "all">("all");
  const [view, setView] = useState<"pipeline" | "list">("pipeline");
  const [isLoading, setIsLoading] = useState(false);

  const handleStatusChange = async (newStatus: "active" | "archived") => {
    setStatusFilter(newStatus);
    setIsLoading(true);
    try {
      const data = await fetchClientsAction(newStatus === "archived");
      setClients(data);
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
        <div className="bg-slate-900/50 rounded-xl border border-slate-800 overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-slate-400">Loading clients...</div>
          ) : filteredClients.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              No {statusFilter} clients found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/80">
                    <th className="p-4 text-sm font-medium text-slate-400">Client</th>
                    <th className="p-4 text-sm font-medium text-slate-400">Company</th>
                    <th className="p-4 text-sm font-medium text-slate-400">Stage</th>
                    <th className="p-4 text-sm font-medium text-slate-400">Team</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredClients.map((client) => (
                    <tr
                      key={client.id}
                      onClick={() => router.push(`/meetings/clients/${client.id}`)}
                      className="hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <td className="p-4">
                        <div className="font-medium text-slate-200">{client.name}</div>
                        <div className="text-sm text-slate-500">{client.email}</div>
                      </td>
                      <td className="p-4 text-slate-300">
                        {client.companyName || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          {formatPipelineStage(client.pipelineStage)}
                        </span>
                      </td>
                      <td className="p-4 text-slate-300">
                        {client.responsibleTeamName || <span className="text-slate-600">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
