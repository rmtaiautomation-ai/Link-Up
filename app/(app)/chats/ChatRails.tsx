import Link from "next/link";
import { PersonAvatar } from "@/components/PersonAvatar";
import { UsersIcon } from "@/components/icons";
import type { ChatPerson, ChatTeam } from "@/lib/chat/types";

/**
 * The People and Teams rail (spec §2) — plain server-rendered links, no client
 * JavaScript required. Selecting a row navigates to the resolver route
 * (chats/u/[userId] or chats/t/[teamId]), which opens the conversation and redirects
 * to the canonical `/chats?c=<id>` view.
 *
 * Collapses to a single column below the `lg` breakpoint, hidden entirely once a
 * conversation is open on a small screen (spec §32's "simple navigation mechanism") —
 * that visibility swap is handled by the parent page via plain CSS classes, not here.
 */
export function ChatRails({ people, teams }: { people: ChatPerson[]; teams: ChatTeam[] }) {
  return (
    <nav aria-label="Chats" className="flex w-full flex-col gap-6 lg:w-80 lg:shrink-0">
      <RailSection title="People">
        {people.length === 0 ? (
          <p className="px-1 text-base text-muted">No one else here yet.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {people.map((person) => (
              <li key={person.userId}>
                <Link
                  href={`/chats/u/${person.userId}`}
                  className="flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-base text-text hover:bg-surface-raised"
                >
                  <PersonAvatar name={person.name} email={person.email} avatarUrl={person.avatarUrl} size={32} />
                  <span className="min-w-0 truncate">{person.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </RailSection>

      <RailSection title="Teams">
        {teams.length === 0 ? (
          <p className="px-1 text-base text-muted">Not on any team yet.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {teams.map((team) => (
              <li key={team.teamId}>
                <Link
                  href={`/chats/t/${team.teamId}`}
                  className="flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-base text-text hover:bg-surface-raised"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-strong text-muted"
                  >
                    <UsersIcon width={16} height={16} />
                  </span>
                  <span className="min-w-0 truncate">{team.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </RailSection>
    </nav>
  );
}

function RailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="px-1 text-base font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </div>
  );
}
