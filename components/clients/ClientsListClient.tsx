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

type ActiveTab = "all" | "pipeline" | "archived";
type SortOption = "recent" | "name_asc" | "company_asc";

const STAGE_BADGE_STYLES: Record<PipelineStage, { pill: string; dot: string }> = {
  new_booking: {
    pill: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
    dot: "bg-blue-600 dark:bg-blue-400",
  },
  meeting_scheduled: {
    pill: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
    dot: "bg-indigo-600 dark:bg-indigo-400",
  },
  meeting_completed: {
    pill: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30",
    dot: "bg-purple-600 dark:bg-purple-400",
  },
  follow_up: {
    pill: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30",
    dot: "bg-fuchsia-600 dark:bg-fuchsia-400",
  },
  proposal: {
    pill: "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30",
    dot: "bg-pink-600 dark:bg-pink-400",
  },
  won: {
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    dot: "bg-emerald-600 dark:bg-emerald-400",
  },
  lost: {
    pill: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-700/40 dark:text-slate-300 dark:border-slate-600/50",
    dot: "bg-slate-500 dark:bg-slate-400",
  },
};

export function ClientsListClient({ initialClients }: { initialClients: Client[] }) {
  const router = useRouter();
  const [archivedClients, setArchivedClients] = useState<Client[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("all");
  const [stageFilter, setStageFilter] = useState<PipelineStage | "all">("all");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);

  // Active results are server props, so a refreshed board cannot retain an old
  // copy in local state after a profile's stage changes.
  const statusFilter = activeTab === "archived" ? "archived" : "active";
  const clients = statusFilter === "active" ? initialClients : archivedClients;

  const handleTabChange = async (newTab: ActiveTab) => {
    const prevStatus = activeTab === "archived" ? "archived" : "active";
    const nextStatus = newTab === "archived" ? "archived" : "active";
    setActiveTab(newTab);
    setSelectedIds(new Set());

    if (prevStatus === nextStatus) return;

    setIsLoading(true);
    try {
      if (nextStatus === "archived") {
        setArchivedClients(await fetchClientsAction(true));
      } else {
        router.refresh();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredClients = useMemo(() => {
    const filtered = clients.filter((c) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesEmail = c.email.toLowerCase().includes(q);
        const matchesCompany = c.companyName?.toLowerCase().includes(q) ?? false;
        if (!matchesName && !matchesEmail && !matchesCompany) return false;
      }

      if (stageFilter !== "all" && c.pipelineStage !== stageFilter) {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "name_asc") {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "company_asc") {
        const compA = a.companyName?.trim() || "zzz";
        const compB = b.companyName?.trim() || "zzz";
        return compA.localeCompare(compB) || a.name.localeCompare(b.name);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [clients, searchQuery, stageFilter, sortBy]);

  const allSelected =
    filteredClients.length > 0 && filteredClients.every((c) => selectedIds.has(c.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredClients.map((c) => c.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rangeLabel =
    filteredClients.length === 0
      ? "0 of 0"
      : `1-${filteredClients.length} of ${filteredClients.length}`;

  return (
    <div className="space-y-5">
      {/* Top Bar: Underline View Tabs on Left, Search + Filter/Sort on Right */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800">
        {/* Underline View Tabs */}
        <div
          role="tablist"
          aria-label="Client CRM views"
          className="flex items-center gap-6 -mb-px overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            onClick={() => handleTabChange("all")}
            className={`pb-3 px-1 text-sm sm:text-base font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "all"
                ? "border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400 font-semibold"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            All Clients
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "pipeline"}
            onClick={() => handleTabChange("pipeline")}
            className={`pb-3 px-1 text-sm sm:text-base font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "pipeline"
                ? "border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400 font-semibold"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            Pipeline
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "archived"}
            onClick={() => handleTabChange("archived")}
            className={`pb-3 px-1 text-sm sm:text-base font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "archived"
                ? "border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400 font-semibold"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            Archived
          </button>
        </div>

        {/* Right Controls: Search Input + Filter | Sort Button Group */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pb-3">
          {/* Find a client search input with right icon block */}
          <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700/90 bg-white dark:bg-slate-900/90 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 shadow-sm overflow-hidden sm:w-64">
            <input
              type="text"
              placeholder="Find a client..."
              aria-label="Find a client"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            <div
              aria-hidden="true"
              className="px-3 py-2 border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-400 flex items-center justify-center"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>
          </div>

          {/* Segmented Filter | Sort Controls */}
          <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700/90 bg-white dark:bg-slate-900/90 divide-x divide-slate-200 dark:divide-slate-700/90 shadow-sm overflow-hidden self-start sm:self-auto">
            {/* Stage Filter */}
            <label className="relative flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
              <svg
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
              <select
                aria-label="Filter by stage"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as PipelineStage | "all")}
                className="bg-transparent text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium focus:outline-none cursor-pointer pr-1"
              >
                <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Filter: All Stages
                </option>
                <option value="new_booking" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  New Booking
                </option>
                <option value="meeting_scheduled" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Meeting Scheduled
                </option>
                <option value="meeting_completed" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Meeting Completed
                </option>
                <option value="follow_up" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Follow-Up
                </option>
                <option value="proposal" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Proposal
                </option>
                <option value="won" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Won
                </option>
                <option value="lost" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Lost
                </option>
              </select>
            </label>

            {/* Sort Control */}
            <label className="relative flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
              <svg
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m3 16 4 4 4-4" />
                <path d="M7 20V4" />
                <path d="m21 8-4-4-4 4" />
                <path d="M17 4v16" />
              </svg>
              <select
                aria-label="Sort clients"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="bg-transparent text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium focus:outline-none cursor-pointer pr-1"
              >
                <option value="recent" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Sort: Recent
                </option>
                <option value="name_asc" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Sort: Name
                </option>
                <option value="company_asc" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200">
                  Sort: Company
                </option>
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Main Content Area: Pipeline Board OR Unified Contacts List Card */}
      {activeTab === "pipeline" ? (
        <PipelineView clients={filteredClients} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-xl overflow-hidden">
          {/* Card Top Bar: Select all & Count */}
          <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50/80 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-sm">
            <label className="inline-flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                disabled={filteredClients.length === 0}
                aria-label="Select all clients"
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-blue-600 focus:ring-blue-500 focus:ring-offset-white dark:focus:ring-offset-slate-900 cursor-pointer disabled:opacity-50"
              />
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Select all
                {selectedIds.size > 0 && (
                  <span className="ml-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                    ({selectedIds.size} selected)
                  </span>
                )}
              </span>
            </label>

            <div className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {rangeLabel}
            </div>
          </div>

          {/* Rows Container */}
          {isLoading ? (
            <div className="flex flex-col items-center justify-center min-h-[16rem] px-6 py-12 text-slate-500 dark:text-slate-400 text-base font-medium">
              Loading clients...
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[16rem] px-6 py-12 text-slate-500 dark:text-slate-400 text-base font-medium">
              No {statusFilter} clients found.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {filteredClients.map((client) => {
                const isSelected = selectedIds.has(client.id);
                const companyDisplay = client.companyName?.trim() || "No Company Info";
                const stageStyle = STAGE_BADGE_STYLES[client.pipelineStage];

                return (
                  <div
                    key={client.id}
                    className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 transition-colors ${
                      isSelected
                        ? "bg-blue-50/70 dark:bg-blue-950/25"
                        : "bg-white dark:bg-transparent hover:bg-slate-50/80 dark:hover:bg-slate-800/45"
                    }`}
                  >
                    {/* Left Column: Checkbox + Avatar + Full Name & Company Name */}
                    <div className="flex items-center gap-4 min-w-0 sm:w-[48%]">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(client.id)}
                        aria-label={`Select ${client.name}`}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-blue-600 focus:ring-blue-500 focus:ring-offset-white dark:focus:ring-offset-slate-900 shrink-0 cursor-pointer"
                      />

                      <Link
                        href={`/meetings/clients/${client.id}` as Route}
                        prefetch={true}
                        className="flex items-center gap-3.5 min-w-0 flex-1 focus:outline-none"
                      >
                        {/* Circular User Icon Avatar */}
                        <div className="w-10 h-10 rounded-full bg-sky-100 dark:bg-blue-500/15 border border-sky-200 dark:border-blue-500/30 text-sky-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:bg-sky-200/70 dark:group-hover:bg-blue-500/25 transition-colors">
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

                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[15px] text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                            {client.name}
                          </div>
                          <div className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {companyDisplay}
                          </div>
                        </div>
                      </Link>

                      <ReadAloudButton
                        textToRead={`Client: ${client.name}. Company: ${companyDisplay}. Email: ${client.email}. Stage: ${formatPipelineStage(client.pipelineStage)}.`}
                        iconSize={18}
                        className="shrink-0"
                      />
                    </div>

                    {/* Right Column: Email (+ optional Phone) & Pipeline Stage Badge */}
                    <Link
                      href={`/meetings/clients/${client.id}` as Route}
                      prefetch={true}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 pl-8 sm:pl-0 sm:w-[52%] min-w-0"
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2 text-sm text-sky-600 dark:text-blue-400 group-hover:text-sky-700 dark:group-hover:text-blue-300 truncate">
                          <svg
                            className="w-4 h-4 text-slate-400 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={1.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect width="20" height="16" x="2" y="4" rx="2" />
                            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                          </svg>
                          <span className="truncate">{client.email}</span>
                        </div>

                        {client.phone && (
                          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 truncate">
                            <svg
                              className="w-3.5 h-3.5 text-slate-400 shrink-0"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={1.8}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                            </svg>
                            <span className="truncate">{client.phone}</span>
                          </div>
                        )}
                      </div>

                      {/* Pipeline Stage Pill */}
                      <div className="flex items-center shrink-0">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${stageStyle.pill}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${stageStyle.dot}`} />
                          {formatPipelineStage(client.pipelineStage)}
                        </span>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
