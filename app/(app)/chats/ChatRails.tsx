import Link from "next/link";
import { PersonAvatar } from "@/components/PersonAvatar";
import { UsersIcon } from "@/components/icons";
import { formatRelativeTime } from "@/lib/dashboard/format";
import type { ChatPerson, ChatTeam } from "@/lib/chat/types";

/**
 * The People and Teams rail (spec §2) — plain server-rendered links, no client
 * JavaScript required. Selecting a row navigates to the resolver route
 * (chats/u/[userId] or chats/t/[teamId]), which opens the conversation and redirects
 * to the canonical `/chats?c=<id>` view.
 *
 * Each row carries a real second line — the actual last message and when, not a
 * placeholder — when a conversation with that person or team already exists. A person
 * or team with no messages yet shows only their name, which is correct: there is
 * nothing true to preview.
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
                <Link href={`/chats/u/${person.userId}`} className="group flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 hover:bg-surface-raised">
                  <PersonAvatar name={person.name} email={person.email} avatarUrl={person.avatarUrl} size={44} />
                  <RailRowText
                    primary={person.name}
                    preview={person.lastMessagePreview}
                    at={person.lastMessageAt}
                  />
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
                <Link href={`/chats/t/${team.teamId}`} className="group flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 hover:bg-surface-raised">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-strong text-muted"
                  >
                    <UsersIcon width={18} height={18} />
                  </span>
                  <RailRowText primary={team.name} preview={team.lastMessagePreview} at={team.lastMessageAt} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </RailSection>
    </nav>
  );
}

/**
 * The name, plus — only when a real message exists — a second line pairing its preview
 * with a relative time, the same "who · what · when" shape a Messenger-style chat list
 * uses. min-h-11 keeps a name-only row (no conversation yet) at the same 44px floor
 * every other control in this app holds to.
 */
function RailRowText({ primary, preview, at }: { primary: string; preview: string | null; at: string | null }) {
  return (
    <span className="flex min-h-11 min-w-0 flex-col justify-center">
      <span className="truncate text-base font-medium text-text">{primary}</span>
      {preview && at && (
        <span className="flex min-w-0 items-baseline gap-1 text-base text-muted">
          <span className="min-w-0 truncate">{preview}</span>
          <span className="shrink-0">· {formatRelativeTime(at)}</span>
        </span>
      )}
    </span>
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
