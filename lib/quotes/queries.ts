import { createClient } from "@/lib/supabase/server";
import type { MotivationalQuote, DashboardQuotePreview } from "./types";
import type { OrgRole } from "@/lib/auth/roles";

/**
 * Fetches motivational quotes for an organization in pinned-first, reverse-chronological order.
 * Joined with author profile, org role badge data, and live like counts.
 */
export async function getQuotes(orgId: string, viewerId: string, limit = 50): Promise<MotivationalQuote[]> {
  const supabase = await createClient();

  const { data: quotes, error: quotesError } = await supabase
    .from("motivational_quotes")
    .select("id, org_id, author_id, content, attribution, is_pinned, created_at")
    .eq("org_id", orgId)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (quotesError || !quotes || quotes.length === 0) {
    if (quotesError) {
      console.error("[quotes] getQuotes error:", quotesError);
    }
    return [];
  }

  const quoteIds = quotes.map((q) => q.id);
  const authorIds = Array.from(new Set(quotes.map((q) => q.author_id)));

  const [{ data: memberRows }, { data: profileRows }, { data: reactionRows }] = await Promise.all([
    supabase
      .from("org_members")
      .select("user_id, role")
      .eq("org_id", orgId)
      .in("user_id", authorIds)
      .is("removed_at", null),
    supabase
      .from("profiles")
      .select("id, full_name, email, avatar_url")
      .in("id", authorIds),
    supabase
      .from("motivational_quote_reactions")
      .select("quote_id, user_id")
      .in("quote_id", quoteIds),
  ]);

  const profilesMap = new Map<string, { full_name: string | null; email: string; avatar_url: string | null }>();
  for (const row of profileRows ?? []) {
    profilesMap.set(row.id, row);
  }

  const rolesMap = new Map<string, OrgRole>();
  for (const row of memberRows ?? []) {
    rolesMap.set(row.user_id, row.role as OrgRole);
  }

  const likesMap = new Map<string, { count: number; likedByViewer: boolean }>();
  for (const row of reactionRows ?? []) {
    const current = likesMap.get(row.quote_id) ?? { count: 0, likedByViewer: false };
    current.count += 1;
    if (row.user_id === viewerId) {
      current.likedByViewer = true;
    }
    likesMap.set(row.quote_id, current);
  }

  return quotes.map((row) => {
    const profile = profilesMap.get(row.author_id);
    const authorName = profile?.full_name?.trim() || profile?.email || "Team Member";
    const authorRole = rolesMap.get(row.author_id) ?? null;
    const likes = likesMap.get(row.id) ?? { count: 0, likedByViewer: false };

    return {
      id: row.id,
      orgId: row.org_id,
      authorId: row.author_id,
      authorName,
      authorEmail: profile?.email ?? "",
      authorAvatarUrl: profile?.avatar_url ?? null,
      authorRole,
      content: row.content,
      attribution: row.attribution ?? null,
      isPinned: Boolean(row.is_pinned),
      likesCount: likes.count,
      likedByViewer: likes.likedByViewer,
      createdAt: row.created_at,
    };
  });
}

/**
 * Fetches the 4 latest motivational quotes for preview on the main Dashboard card.
 */
export async function getRecentQuotesForDashboard(
  orgId: string,
  limit = 4,
): Promise<DashboardQuotePreview[]> {
  const supabase = await createClient();

  const { data: quotes, error } = await supabase
    .from("motivational_quotes")
    .select("id, author_id, content, attribution, created_at")
    .eq("org_id", orgId)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !quotes || quotes.length === 0) {
    if (error) console.error("[quotes] getRecentQuotesForDashboard error:", error);
    return [];
  }

  const authorIds = Array.from(new Set(quotes.map((q) => q.author_id)));
  const { data: profileRows } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .in("id", authorIds);

  const profilesMap = new Map<string, { full_name: string | null; email: string }>();
  for (const row of profileRows ?? []) {
    profilesMap.set(row.id, row);
  }

  return quotes.map((row) => {
    const profile = profilesMap.get(row.author_id);
    const authorName = profile?.full_name?.trim() || profile?.email || "Team Member";

    return {
      id: row.id,
      content: row.content,
      attribution: row.attribution ?? null,
      authorName,
      createdAt: row.created_at,
    };
  });
}
