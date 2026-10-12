import { createClient } from "@/lib/supabase/server";
import { getAccessState } from "@/lib/auth/access";
import type { Client } from "./types";

/**
 * Get all active clients for the organization, optionally filtered.
 * Enforces organization isolation automatically via RLS and the org_id filter.
 */
export async function getClients({ archived = false }: { archived?: boolean } = {}): Promise<Client[]> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return [];

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("clients")
    .select(`
      id,
      org_id,
      name,
      email,
      company_name,
      phone,
      pipeline_stage,
      outcome,
      responsible_team_id,
      last_activity_at,
      is_archived,
      created_at,
      teams ( name )
    `)
    .eq("org_id", access.membership.orgId)
    .eq("is_archived", archived)
    .order("last_activity_at", { ascending: false });

  if (error || !data) {
    console.error("Error fetching clients:", error);
    return [];
  }

  // Cast and format the DB response
  return data.map((row: any) => ({
    id: row.id,
    orgId: row.org_id,
    name: row.name,
    email: row.email,
    companyName: row.company_name,
    phone: row.phone,
    pipelineStage: row.pipeline_stage,
    outcome: row.outcome,
    responsibleTeamId: row.responsible_team_id,
    lastActivityAt: row.last_activity_at,
    isArchived: row.is_archived,
    createdAt: row.created_at,
    responsibleTeamName: row.teams?.name ?? null,
  })) as Client[];
}

export async function getClientById(clientId: string) {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return { client: null, followUps: [], notes: [], activities: [], meetings: [] };
  }

  const supabase = await createClient();

  // Run all queries concurrently in parallel to avoid round-trip waterflow
  const [
    { data: clientData, error: clientError },
    { data: followUpsData },
    { data: notesData },
    { data: activitiesData },
    { data: meetingsData },
  ] = await Promise.all([
    supabase
      .from("clients")
      .select(`
        id, org_id, name, email, company_name, phone, pipeline_stage, outcome, responsible_team_id, last_activity_at, is_archived, created_at,
        teams ( name )
      `)
      .eq("id", clientId)
      .eq("org_id", access.membership.orgId)
      .single(),
    supabase
      .from("client_follow_ups")
      .select("*")
      .eq("client_id", clientId)
      .order("due_date", { ascending: true }),
    supabase
      .from("client_notes")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("client_activities")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("meetings")
      .select("id, title, status, meeting_type, started_at, starts_at, duration_seconds, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false }),
  ]);

  if (clientError || !clientData) {
    return { client: null, followUps: [], notes: [], activities: [], meetings: [] };
  }

  // These ownership columns reference auth.users, which is not a public REST
  // relationship. Resolve names through the same-ID public profiles under RLS.
  const profileIds = [...new Set([
    ...(followUpsData ?? []).map((row) => row.assigned_to_id),
    ...(notesData ?? []).map((row) => row.author_id),
    ...(activitiesData ?? []).map((row) => row.author_id),
  ].filter((id): id is string => typeof id === "string"))];
  const { data: profiles } = profileIds.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", profileIds)
    : { data: [] };
  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.full_name ?? profile.email]));

  const client = {
    id: clientData.id,
    orgId: clientData.org_id,
    name: clientData.name,
    email: clientData.email,
    companyName: clientData.company_name,
    phone: clientData.phone,
    pipelineStage: clientData.pipeline_stage,
    outcome: clientData.outcome,
    responsibleTeamId: clientData.responsible_team_id,
    lastActivityAt: clientData.last_activity_at,
    isArchived: clientData.is_archived,
    createdAt: clientData.created_at,
    responsibleTeamName: Array.isArray(clientData.teams) ? (clientData.teams[0] as any)?.name : (clientData.teams as any)?.name ?? null,
  } as import("./types").Client;

  const followUps = (followUpsData || []).map((r: any) => ({
    id: r.id,
    clientId: r.client_id,
    title: r.title,
    assignedToId: r.assigned_to_id,
    dueDate: r.due_date,
    status: r.status,
    notes: r.notes,
    createdAt: r.created_at,
    completedAt: r.completed_at,
    assignedToName: names.get(r.assigned_to_id) ?? null,
  })) as import("./types").ClientFollowUp[];

  const notes = (notesData || []).map((r: any) => ({
    id: r.id,
    clientId: r.client_id,
    authorId: r.author_id,
    text: r.text,
    createdAt: r.created_at,
    authorName: names.get(r.author_id) ?? null,
  })) as import("./types").ClientNote[];

  const activities = (activitiesData || []).map((r: any) => ({
    id: r.id,
    clientId: r.client_id,
    authorId: r.author_id,
    type: r.type,
    details: r.details,
    createdAt: r.created_at,
    authorName: names.get(r.author_id) ?? null,
  })) as import("./types").ClientActivity[];

  const meetings = meetingsData || [];

  return {
    client,
    followUps,
    notes,
    activities,
    meetings,
  };
}

export async function getOrgMembers() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return [];

  const supabase = await createClient();

  const { data } = await supabase
    .from("org_members")
    .select("user_id, profiles!inner(full_name, email)")
    .eq("org_id", access.membership.orgId)
    .eq("status", "active")
    .is("removed_at", null);

  return (data || []).map((row: any) => {
    // Determine the name
    let name = "Unknown";
    if (row.profiles) {
      if (Array.isArray(row.profiles)) {
        name = row.profiles[0]?.full_name || row.profiles[0]?.email || "Unknown";
      } else {
        name = row.profiles.full_name || row.profiles.email || "Unknown";
      }
    }
    return {
      id: row.user_id,
      name
    };
  });
}
