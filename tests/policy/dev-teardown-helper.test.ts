import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const helperPath = fileURLToPath(
  new URL("../../supabase/seed/dev_teardown_helper.sql", import.meta.url),
);
const helperSql = readFileSync(helperPath, "utf8");

describe("development teardown helper", () => {
  test("resolves follow-up ownership through the current CRM client relationship", () => {
    expect(helperSql).not.toMatch(
      /delete\s+from\s+public\.client_follow_ups\s+where\s+org_id/i,
    );
    expect(helperSql).toMatch(
      /delete\s+from\s+public\.client_follow_ups\s+where\s+client_id\s+in\s*\(\s*select\s+id\s+from\s+public\.clients\s+where\s+org_id\s*=\s*any\(v_org_ids\)\s*\)/i,
    );
  });

  test("removes meeting and CRM rows before their team parents", () => {
    const meetings = helperSql.indexOf("delete from public.meetings");
    const clients = helperSql.indexOf("delete from public.clients");
    const teams = helperSql.indexOf("delete from public.teams");

    expect(meetings).toBeGreaterThan(-1);
    expect(clients).toBeGreaterThan(meetings);
    expect(teams).toBeGreaterThan(clients);
  });

  test("keeps the helper restricted to service-role execution", () => {
    expect(helperSql).toContain(
      "revoke execute on function public.dev_purge_test_data() from public, anon, authenticated;",
    );
    expect(helperSql).toContain(
      "grant execute on function public.dev_purge_test_data() to service_role;",
    );
  });
});
