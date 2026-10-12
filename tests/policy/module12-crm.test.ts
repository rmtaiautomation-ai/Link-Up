import { expect, test, vi } from "vitest";
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: "allowed", membership: { orgId: "qa-org" } }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  from: (table: string) => {
    let invalidJoin = false;
    const rows: Record<string, unknown[]> = {
      clients: [{ id: "qa-client", org_id: "qa-org", name: "QA Client" }],
      client_follow_ups: [{ id: "qa-task", client_id: "qa-client", assigned_to_id: "qa-agent", title: "QA follow-up" }],
      client_notes: [{ id: "qa-note", client_id: "qa-client", author_id: "qa-agent", text: "QA note" }],
      client_activities: [{ id: "qa-activity", client_id: "qa-client", author_id: "qa-agent", type: "note_added" }],
      profiles: [{ id: "qa-agent", full_name: "QA Agent", email: "qa@example.com" }],
      org_members: [{ user_id: "qa-agent", profiles: { full_name: "QA Agent", email: "qa@example.com" } }],
    };
    const result = () => invalidJoin ? { data: null, error: { code: "PGRST200" } } : { data: rows[table] ?? [], error: null };
    const builder = {
      select: (columns: string) => { invalidJoin = columns.includes("auth_users"); return builder; },
      eq: () => builder, in: () => builder, is: () => builder, order: () => builder,
      single: async () => ({ data: (rows[table] ?? [])[0], error: null }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve),
    };
    return builder;
  },
}) }));
import { getClientById, getOrgMembers } from "@/lib/clients/queries";
test("CRM returns follow-ups, notes, and activity using public profiles", async () => {
  const result = await getClientById("qa-client");
  expect(result.followUps).toHaveLength(1);
  expect(result.followUps[0]?.assignedToName).toBe("QA Agent");
  expect(result.notes[0]?.authorName).toBe("QA Agent");
  expect(result.activities[0]?.authorName).toBe("QA Agent");
});
test("responsible-person choices come from the public profile relationship", async () => {
  expect(await getOrgMembers()).toEqual([{ id: "qa-agent", name: "QA Agent" }]);
});
