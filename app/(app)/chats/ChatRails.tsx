"use client";

import { useState } from "react";
import { PersonAvatar } from "@/components/PersonAvatar";
import { UsersIcon, SearchIcon } from "@/components/icons";
import { formatRelativeTime } from "@/lib/dashboard/format";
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
  onSelectPerson,
  onSelectTeam,
}: {
  people: ChatPerson[];
  teams: ChatTeam[];
  activeId: string | null;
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
              className="w-full rounded-full border-none bg-chat-surface-fg/10 py-1.5 pl-9 pr-3 text-sm text-chat-sidebar-fg placeholder:text-chat-sidebar-muted focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab("people")}
            className={`rounded-full px-4 py-1.5 text-base font-medium transition-colors ${
              activeTab === "people" 
                ? "bg-chat-surface-fg/15 text-chat-surface-fg" 
                : "text-chat-surface-muted hover:bg-chat-surface-fg/10"
            }`}
          >
            People
          </button>
          <button
            onClick={() => setActiveTab("teams")}
            className={`rounded-full px-4 py-1.5 text-base font-medium transition-colors ${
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
                return (
                  <li key={person.userId}>
                    <button
                      type="button"
                      onClick={() => onSelectPerson(person.userId)}
                      className={`group flex w-full items-center gap-3 rounded-[var(--radius-panel)] px-2 py-2 text-left transition-colors ${
                        isActive ? "bg-chat-sidebar-active" : "hover:bg-chat-surface-fg/10"
                      }`}
                    >
                      <PersonAvatar name={person.name} email={person.email} avatarUrl={person.avatarUrl} size={48} />
                      <RailRowText
                        primary={person.name}
                        preview={person.lastMessagePreview}
                        at={person.lastMessageAt}
                        isActive={isActive}
                      />
                    </button>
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
                  <li key={team.teamId}>
                    <button
                      type="button"
                      onClick={() => onSelectTeam(team.teamId)}
                      className={`group flex w-full items-center gap-3 rounded-[var(--radius-panel)] px-2 py-2 text-left transition-colors ${
                        isActive ? "bg-chat-sidebar-active" : "hover:bg-chat-surface-fg/10"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-chat-surface-fg/10 text-chat-surface-fg"
                      >
                        <UsersIcon width={24} height={24} />
                      </span>
                      <RailRowText 
                        primary={team.name} 
                        preview={team.lastMessagePreview} 
                        at={team.lastMessageAt} 
                        isActive={isActive} 
                      />
                    </button>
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
  isActive
}: { 
  primary: string; 
  preview: string | null; 
  at: string | null;
  isActive?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <span className="truncate text-base font-semibold text-chat-sidebar-fg">{primary}</span>
        {preview ? (
          <span className={`min-w-0 truncate text-[15px] ${isActive ? "text-chat-sidebar-fg/80" : "text-chat-sidebar-muted"}`}>
            {preview} {at && `· ${formatRelativeTime(at)}`}
          </span>
        ) : (
          <span className="min-w-0 truncate text-[15px] text-chat-sidebar-muted italic">
            Say hi!
          </span>
        )}
      </div>
      
      {/* Unread indicator dot */}
      {!isActive && preview && (
        <div className="h-3 w-3 shrink-0 rounded-full bg-chat-bubble-own shadow-xs" />
      )}
    </div>
  );
}

