"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import type { Client, PipelineStage } from "@/lib/clients/types";
import { formatPipelineStage } from "@/lib/clients/format";
import type { Route } from "next";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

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
  const containerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    checkScroll();
    el.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", checkScroll);
    return () => {
      el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [checkScroll, clients]);

  const handleScroll = (direction: "left" | "right") => {
    const el = containerRef.current;
    if (!el) return;
    const scrollAmount = 340; // Column width (320px) + gap (20px)
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  const clientsByStage = STAGES.reduce((acc, stage) => {
    acc[stage] = clients.filter((c) => c.pipelineStage === stage);
    return acc;
  }, {} as Record<PipelineStage, Client[]>);

  return (
    <div className="relative w-full">
      {/* Left Arrow Button */}
      <button
        type="button"
        onClick={() => handleScroll("left")}
        disabled={!canScrollLeft}
        aria-label="Scroll pipeline left"
        title="Scroll left"
        className={`absolute -left-2 sm:-left-4 top-0 h-12 w-10 sm:w-11 z-30 flex items-center justify-center rounded-xl bg-white/95 dark:bg-slate-950/95 border-2 border-slate-300 dark:border-white text-slate-800 dark:text-white shadow-lg backdrop-blur-md transition-all ${
          canScrollLeft
            ? "opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800 hover:scale-105 active:scale-95 cursor-pointer"
            : "opacity-45 hover:opacity-60 cursor-not-allowed"
        }`}
      >
        <svg
          className="w-5 h-5 sm:w-6 sm:h-6 text-slate-800 dark:text-white"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      {/* Right Arrow Button */}
      <button
        type="button"
        onClick={() => handleScroll("right")}
        disabled={!canScrollRight}
        aria-label="Scroll pipeline right"
        title="Scroll right"
        className={`absolute -right-2 sm:-right-4 top-0 h-12 w-10 sm:w-11 z-30 flex items-center justify-center rounded-xl bg-white/95 dark:bg-slate-950/95 border-2 border-slate-300 dark:border-white text-slate-800 dark:text-white shadow-lg backdrop-blur-md transition-all ${
          canScrollRight
            ? "opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800 hover:scale-105 active:scale-95 cursor-pointer"
            : "opacity-45 hover:opacity-60 cursor-not-allowed"
        }`}
      >
        <svg
          className="w-5 h-5 sm:w-6 sm:h-6 text-slate-800 dark:text-white"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>

      {/* Scrollable Columns Container */}
      <div 
        ref={containerRef}
        className="flex overflow-x-auto pb-8 gap-5 snap-x scrollbar scrollbar-thumb-slate-300 dark:scrollbar-thumb-[var(--color-border)] scrollbar-track-slate-100 dark:scrollbar-track-slate-900/50 scroll-smooth"
      >
      {STAGES.map((stage, index) => {
        const columnClients = clientsByStage[stage];
        const isFirst = index === 0;
        const isLast = index === STAGES.length - 1;
        const colorClass = STAGE_COLORS[stage];

        return (
          <div key={stage} className="min-w-[320px] flex-shrink-0 flex flex-col gap-4 snap-start">
            
            {/* Chevron Arrow Header */}
            <div 
              className={`group h-12 flex items-center justify-between font-bold text-sm uppercase tracking-wider ${colorClass} ${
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
              <div className="flex items-center gap-2.5">
                <span>{formatPipelineStage(stage)} / {columnClients.length}</span>
                <ReadAloudButton
                  textToRead={`Stage: ${formatPipelineStage(stage)}. ${columnClients.length} clients in this stage.`}
                  iconSize={16}
                  className="bg-black/20 border-white/30 text-white"
                />
              </div>
            </div>

            {/* Column Body / Cards Container */}
            <div className="flex-1 bg-slate-100/70 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 min-h-[600px] flex flex-col gap-4">
              {columnClients.map(client => {
                const hasCompany = Boolean(client.companyName && client.companyName.trim());
                const primaryTitle = hasCompany ? client.companyName : client.name;
                const secondaryTitle = hasCompany ? client.name : "No Company Info";

                return (
                  <Link 
                    key={client.id}
                    href={`/meetings/clients/${client.id}` as Route}
                    prefetch={true}
                    className="bg-white dark:bg-surface-raised border border-slate-200 dark:border-border rounded-[var(--radius-panel)] p-4 shadow-sm dark:shadow-[var(--shadow-card)] cursor-pointer hover:border-blue-500 dark:hover:border-focus transition-all flex flex-col gap-2 block group"
                  >
                    {/* Primary Line: Company Name & Read Aloud Button directly beside */}
                    <div className="flex items-center gap-2.5">
                      <div className="font-extrabold text-slate-900 dark:text-text text-base tracking-tight truncate flex items-center gap-2 group-hover:text-blue-600 dark:group-hover:text-focus transition-colors min-w-0">
                        <span aria-hidden="true" className="text-base shrink-0">
                          {hasCompany ? "🏢" : "👤"}
                        </span>
                        <span className="truncate">{primaryTitle}</span>
                      </div>
                      <ReadAloudButton
                        textToRead={`Client: ${primaryTitle}. Contact: ${secondaryTitle}. Stage: ${formatPipelineStage(stage)}.`}
                        iconSize={16}
                        className="shrink-0"
                      />
                    </div>
                    
                    {/* Secondary Line: Contact Full Name (or No Company Info) */}
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-500 dark:text-muted truncate pl-0.5">
                      <span aria-hidden="true" className="text-xs shrink-0 text-slate-400 dark:text-muted">
                        {hasCompany ? "👤" : "🏢"}
                      </span>
                      <span className="truncate">{secondaryTitle}</span>
                    </div>
                  </Link>
                );
              })}
            </div>

          </div>
        );
      })}
      </div>
    </div>
  );
}
