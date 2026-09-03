import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import {
  AnnouncementIcon,
  BellIcon,
  ChatIcon,
  QuoteIcon,
  SettingsIcon,
  UsersIcon,
} from "@/components/icons";

/**
 * The Robots Helper home — a grid of six equal cards.
 *
 * TEMPORARY DATA: Chats / Announcements / Quotes / Notification below are hand-written
 * sample rows, not live data. They exist so the card sizing and layout can be reviewed
 * with every card full and identical. Each SAMPLE_* array gets swapped for a real query
 * when that section is actually built. The Teams card IS live as of Module 3.
 *
 * Every card renders the same shape — a four-item list of `primary` + `secondary` — and
 * DashboardCard pins the box to a fixed height (`sm:h-80`), so the six cards are exactly
 * one size on desktop and tablet.
 */

const SAMPLE_CHATS: { primary: string; secondary: string }[] = [
  { primary: "Alan Turing", secondary: "“The staging build is green — ready for review.”" },
  { primary: "Grace Hopper", secondary: "“Pushed the intake-form automation, take a look.”" },
  { primary: "Ada Lovelace", secondary: "“Can we move the 3 PM sync to tomorrow?”" },
  { primary: "Katherine Johnson", secondary: "“Client approved the revised estimate.”" },
];

const SAMPLE_ANNOUNCEMENTS: { primary: string; secondary: string }[] = [
  { primary: "Office closed Friday for the long weekend", secondary: "Posted 2d ago" },
  { primary: "New expense policy takes effect Oct 1", secondary: "Posted 4d ago" },
  { primary: "Q3 all-hands recording is now available", secondary: "Posted 1w ago" },
  { primary: "Welcome to the team, Priya Nair", secondary: "Posted 1w ago" },
];

const SAMPLE_QUOTES: { primary: string; secondary: string }[] = [
  { primary: "Sunrise Solar — $12,400", secondary: "Sent · awaiting approval" },
  { primary: "ABC Construction — $8,900", secondary: "Draft" },
  { primary: "Reyes Roofing — $21,750", secondary: "Approved" },
  { primary: "Webb Contracting — $5,200", secondary: "Sent" },
];

const SAMPLE_NOTIFICATIONS: { primary: string; secondary: string }[] = [
  { primary: "New client booking — Marcus Webb", secondary: "5m ago" },
  { primary: "Alan mentioned you in Chats", secondary: "1h ago" },
  { primary: "Quote approved — Reyes Roofing", secondary: "3h ago" },
  { primary: "Follow-up due today — XYZ Roofing", secondary: "1d ago" },
];

const SETTINGS_ROWS: { primary: string; secondary: string }[] = [
  { primary: "Account", secondary: "Name, email, and role" },
  { primary: "Appearance", secondary: "Light, dark, or follow device" },
  { primary: "Organization", secondary: "People & teams" },
  { primary: "Session", secondary: "Sign out" },
];

/** One row shape for every card, so all six fill to the same height. */
function CardList({ rows }: { rows: { primary: string; secondary: string }[] }) {
  return (
    <ul className="flex min-w-0 flex-col gap-3">
      {rows.map((row) => (
        <li
          key={row.primary}
          className="flex min-w-0 flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
        >
          <span className="truncate text-base font-medium">{row.primary}</span>
          <span className="truncate text-base text-muted">{row.secondary}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function HomePage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { membership } = access;

  // The Teams card is live: the caller's active teams with member counts, most-populated
  // first, capped to what fits the card. "Manage" opens the full Teams area.
  const supabase = await createClient();
  const { data: teamRowsRaw } = await supabase
    .from("teams")
    .select("id, name")
    .eq("org_id", membership.orgId)
    .is("archived_at", null)
    .order("name");
  const { data: teamMemberRows } = await supabase
    .from("team_members")
    .select("team_id")
    .is("removed_at", null);

  const teamCounts = new Map<string, number>();
  for (const row of teamMemberRows ?? []) {
    teamCounts.set(row.team_id, (teamCounts.get(row.team_id) ?? 0) + 1);
  }
  const teamRows = (teamRowsRaw ?? [])
    .map((t) => ({ name: t.name, count: teamCounts.get(t.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 4)
    .map((t) => ({
      primary: t.name,
      secondary: `${t.count} ${t.count === 1 ? "member" : "members"}`,
    }));

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <span aria-hidden="true" className="block h-1 w-12 rounded-full bg-accent" />
        <h1 className="text-3xl font-bold text-text">Welcome to Robots Helper</h1>
        <p className="text-lg text-muted">{membership.orgName}</p>
      </header>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <DashboardCard title="Chats" icon={<ChatIcon />} action={{ href: "/chats", label: "View Chats" }}>
          <CardList rows={SAMPLE_CHATS} />
        </DashboardCard>

        <DashboardCard title="Announcements" icon={<AnnouncementIcon />}>
          <CardList rows={SAMPLE_ANNOUNCEMENTS} />
        </DashboardCard>

        <DashboardCard title="Quotes" icon={<QuoteIcon />}>
          <CardList rows={SAMPLE_QUOTES} />
        </DashboardCard>

        <DashboardCard
          title="Notification"
          icon={<BellIcon />}
          action={{ href: "/notifications", label: "View all" }}
        >
          <CardList rows={SAMPLE_NOTIFICATIONS} />
        </DashboardCard>

        <DashboardCard title="Teams" icon={<UsersIcon />} action={{ href: "/teams", label: "Manage" }}>
          {teamRows.length === 0 ? (
            <p className="text-base text-muted">No teams yet.</p>
          ) : (
            <CardList rows={teamRows} />
          )}
        </DashboardCard>

        <DashboardCard
          title="Settings"
          icon={<SettingsIcon />}
          action={{ href: "/settings", label: "Open" }}
        >
          <CardList rows={SETTINGS_ROWS} />
        </DashboardCard>
      </div>
    </div>
  );
}
