"use client";

import { useState } from "react";
import { PersonAvatar } from "@/components/PersonAvatar";
import { UsersIcon, SearchIcon } from "@/components/icons";
import { formatRelativeTime } from "@/lib/dashboard/format";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import type { ChatPerson, ChatTeam } from "@/lib/chat/types";

/**
 * Messenger-style People and Teams rail.
 * Tabs to switch between People and Teams, a search bar to filter,
 * and a full-height scrollable list of conversations.
 *
 * Selection is handled via callbacks — no page navigation, so the sidebar
 * stays completely stable while the conversation panel updates.
 */
export function ChatRails({
  people,
  teams,
  activeId,
  busyUserIds = [],
  onSelectPerson,
  onSelectTeam,
}: {
  people: ChatPerson[];
  teams: ChatTeam[];
  activeId: string | null;
  busyUserIds?: string[];
  onSelectPerson: (userId: string) => void;
  onSelectTeam: (teamId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<"people" | "teams">("people");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredPeople = people.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredTeams = teams.filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex h-full w-full flex-col bg-chat-sidebar-bg text-chat-sidebar-fg">
      {/* Header */}
      <div className="flex flex-col gap-3 px-4 pb-2 pt-4">
        {/* Chats title & Search in one line */}
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight shrink-0 text-chat-sidebar-fg">Chats</h1>
          
          <div className="relative min-w-0 flex-1">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-chat-surface-muted">
              <SearchIcon width={16} height={16} />
            </div>
            <input
              type="text"
              placeholder="Search Messenger"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search Messenger"
              className="min-h-11 w-full rounded-full border-none bg-chat-surface-fg/10 py-1.5 pl-9 pr-3 text-base text-chat-sidebar-fg placeholder:text-chat-sidebar-muted focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab("people")}
            className={`min-h-11 min-w-11 rounded-full px-4 py-1.5 text-base font-medium transition-colors ${
              activeTab === "people" 
                ? "bg-chat-surface-fg/15 text-chat-surface-fg" 
                : "text-chat-surface-muted hover:bg-chat-surface-fg/10"
            }`}
          >
            People
          </button>
          <button
            onClick={() => setActiveTab("teams")}
            className={`min-h-11 min-w-11 rounded-full px-4 py-1.5 text-base font-medium transition-colors ${
              activeTab === "teams" 
                ? "bg-chat-surface-fg/15 text-chat-surface-fg" 
                : "text-chat-surface-muted hover:bg-chat-surface-fg/10"
            }`}
          >
            Teams
          </button>
        </div>
      </div>

      {/* Scrollable List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {activeTab === "people" && (
          <ul className="flex flex-col gap-1">
            {filteredPeople.length === 0 ? (
              <li className="px-2 py-4 text-center text-base text-chat-sidebar-muted">
                {searchQuery ? "No matches found." : "No one else here yet."}
              </li>
            ) : (
              filteredPeople.map((person) => {
                const isActive = activeId === person.userId;
                const isBusy = busyUserIds.includes(person.userId);
                return (
                  <li
                    key={person.userId}
                    className={`group flex w-full items-center justify-between rounded-[var(--radius-panel)] px-2 py-2 transition-colors ${
                      isActive ? "bg-chat-sidebar-active" : "hover:bg-chat-surface-fg/10"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPerson(person.userId)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
                    >
                      <div className="relative shrink-0">
                        <PersonAvatar name={person.name} email={person.email} avatarUrl={person.avatarUrl} size={74} />
                        <span
                          className={`absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full border-2 border-chat-sidebar-bg ${
                            isBusy ? "bg-red-500 shadow-sm" : "bg-emerald-500 shadow-sm"
                          }`}
                          title={isBusy ? "Busy - On a call" : "Active now"}
                        />
                      </div>
                      <RailRowText
                        primary={person.name}
                        preview={person.lastMessagePreview}
                        at={person.lastMessageAt}
                        isActive={isActive}
                        isBusy={isBusy}
                      />
                    </button>
                    <div className="flex items-center pl-2 shrink-0">
                      <ReadAloudButton
                        textToRead={isBusy ? `${person.name}. Busy, on a call.` : person.name}
                        hoverOnly={false}
                        size={44}
                        iconSize={22}
                        className="rounded-full bg-chat-surface-fg/10 text-chat-surface-fg hover:bg-chat-surface-fg/25 transition-all active:scale-95"
                      />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        )}

        {activeTab === "teams" && (
          <ul className="flex flex-col gap-1">
            {filteredTeams.length === 0 ? (
              <li className="px-2 py-4 text-center text-base text-chat-sidebar-muted">
                {searchQuery ? "No matches found." : "Not on any team yet."}
              </li>
            ) : (
              filteredTeams.map((team) => {
                const isActive = activeId === team.teamId;
                return (
                  <li
                    key={team.teamId}
                    className={`group flex w-full items-center justify-between rounded-[var(--radius-panel)] px-2 py-2 transition-colors ${
                      isActive ? "bg-chat-sidebar-active" : "hover:bg-chat-surface-fg/10"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTeam(team.teamId)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-chat-surface-fg/10 text-chat-surface-fg"
                      >
                        <UsersIcon width={32} height={32} />
                      </span>
                      <RailRowText 
                        primary={team.name} 
                        preview={team.lastMessagePreview} 
                        at={team.lastMessageAt} 
                        isActive={isActive} 
                      />
                    </button>
                    <div className="flex items-center pl-2 shrink-0">
                      <ReadAloudButton
                        textToRead={team.name}
                        hoverOnly={false}
                        size={44}
                        iconSize={22}
                        className="rounded-full bg-chat-surface-fg/10 text-chat-surface-fg hover:bg-chat-surface-fg/25 transition-all active:scale-95"
                      />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

function RailRowText({ 
  primary, 
  preview, 
  at,
  isActive,
  isBusy,
}: { 
  primary: string; 
  preview: string | null; 
  at: string | null;
  isActive?: boolean;
  isBusy?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <span className="truncate text-xl font-bold text-chat-sidebar-fg">{primary}</span>
        {isBusy ? (
          <span className="flex items-center gap-1.5 text-base font-semibold text-red-400">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
            Busy - On a call
          </span>
        ) : preview ? (
          <span className={`min-w-0 truncate text-lg ${isActive ? "text-chat-sidebar-fg/80" : "text-chat-sidebar-muted"}`}>
            {preview} {at && `· ${formatRelativeTime(at)}`}
          </span>
        ) : (
          <span className="min-w-0 truncate text-lg text-chat-sidebar-muted italic">
            Say hi!
          </span>
        )}
      </div>
      
      {/* Unread indicator dot */}
      {!isActive && preview && !isBusy && (
        <div className="h-3 w-3 shrink-0 rounded-full bg-chat-bubble-own shadow-xs" />
      )}
    </div>
  );
}

