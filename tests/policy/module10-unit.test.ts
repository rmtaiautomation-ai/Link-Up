import { describe, expect, test, vi } from "vitest";
import {
  detectDocumentTitle,
  sanitizeDocTitle,
  formatDocFooter,
} from "@/lib/chat/drive-title";
import { resolveDriveFolder } from "@/lib/chat/drive-docs";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

let mockAccessState: any = { kind: "signed-out" };
vi.mock("@/lib/auth/access", () => ({
  getAccessState: vi.fn(() => Promise.resolve(mockAccessState)),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() => Promise.resolve({ data: null, error: { message: "Not found" } })),
          order: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
      })),
    })),
  })),
}));

import {
  saveMessageToGoogleDoc,
  getDriveSavePreview,
  getMessageSavedStatus,
} from "@/lib/chat/drive-actions";

describe("Module 10 Phase 2 — Title Detection Hierarchy (Spec §8-§11)", () => {
  test("Rule 1 (Preferred): Detects first line separated by blank line with high confidence", () => {
    const message = `Solar Appointment Setter — Master Prompt

This prompt is designed to handle objection handling for residential solar leads.
It covers utility bill analysis, tax incentives, and net metering.`;

    const result = detectDocumentTitle(message);
    expect(result.ruleMatched).toBe("separated_first_line");
    expect(result.confidence).toBe("high");
    expect(result.title).toBe("Solar Appointment Setter — Master Prompt");
  });

  test("Rule 2 (Secondary): Detects Markdown heading (#, ##) with high confidence", () => {
    const h1Message = `# Residential Solar Strategy
Here is the roadmap for Q4 residential solar installations.`;
    const h1Result = detectDocumentTitle(h1Message);
    expect(h1Result.ruleMatched).toBe("markdown_heading");
    expect(h1Result.confidence).toBe("high");
    expect(h1Result.title).toBe("Residential Solar Strategy");

    const h2Message = `## Contractor Onboarding SOP
1. Verify license and insurance.
2. Sign subcontractor agreement.`;
    const h2Result = detectDocumentTitle(h2Message);
    expect(h2Result.ruleMatched).toBe("markdown_heading");
    expect(h2Result.confidence).toBe("high");
    expect(h2Result.title).toBe("Contractor Onboarding SOP");
  });

  test("Rule 2 (Secondary): Detects leading bold text with high confidence", () => {
    const boldMessage = `**Social Media Calendar — October**
Weekly posting schedule for LinkedIn and Facebook.`;
    const boldResult = detectDocumentTitle(boldMessage);
    expect(boldResult.ruleMatched).toBe("leading_bold");
    expect(boldResult.confidence).toBe("high");
    expect(boldResult.title).toBe("Social Media Calendar — October");
  });

  test("Rule 3 (Fallback): Unstructured text returns low confidence to prompt user", () => {
    const unstructured = `We met with the client today and discussed their energy consumption patterns over the last 12 months. They requested a revision of the initial financial proposal.`;
    const result = detectDocumentTitle(unstructured);
    expect(result.confidence).toBe("low");
    expect(result.ruleMatched).toBe("fallback");
    expect(result.title).toMatch(/^Chat Note —/);
  });

  test("Rule 3 (Fallback): Empty or whitespace-only body returns default fallback", () => {
    const emptyResult = detectDocumentTitle("   ");
    expect(emptyResult.confidence).toBe("low");
    expect(emptyResult.ruleMatched).toBe("fallback");
    expect(emptyResult.title).toBe("Untitled Chat Document");
  });

  test("Sanitizes invalid filesystem characters while preserving exact casing", () => {
    const raw = `Solar / HVAC: "Master Proposal" <2026> | Draft?*`;
    const sanitized = sanitizeDocTitle(raw);
    expect(sanitized).not.toContain("/");
    expect(sanitized).not.toContain(":");
    expect(sanitized).not.toContain('"');
    expect(sanitized).not.toContain("<");
    expect(sanitized).not.toContain(">");
    expect(sanitized).not.toContain("|");
    expect(sanitized).not.toContain("?");
    expect(sanitized).not.toContain("*");
    // Preserves capitalization verbatim (Spec §11)
    expect(sanitized).toContain("Solar");
    expect(sanitized).toContain("HVAC");
    expect(sanitized).toContain("Master Proposal");
  });

  test("Preserves title exactly without appending suffixes or version numbers (Spec §11)", () => {
    const message = `Automation Workflow V1

Step 1: Webhook received.
Step 2: Parse payload.`;
    const result = detectDocumentTitle(message);
    expect(result.title).toBe("Automation Workflow V1");
    expect(result.title).not.toContain("Robots Helper");
  });
});

describe("Module 10 Phase 2 — Document Footer Formatting (Spec §25)", () => {
  test("Appends standardized source footer with user name and date", () => {
    const testDate = new Date("2026-10-01T14:30:00Z");
    const footer = formatDocFooter("Horace", testDate);
    expect(footer).toContain("---");
    expect(footer).toContain("Source: Robots Helper Chat");
    expect(footer).toContain("Saved by: Horace");
    expect(footer).toContain("Saved:");
  });
});

describe("Module 10 Phase 2 — Deterministic Folder Routing (Spec §14-§19)", () => {
  const fakeOrgId = "00000000-0000-0000-0000-000000000001";

  // Mock Supabase client simulating drive_routing_rules table
  function createMockSupabase(rules: Array<{
    id: string;
    keyword: string;
    folder_name: string;
    folder_id?: string | null;
    priority: number;
    match_type: "exact" | "starts_with" | "contains";
  }>) {
    return {
      from: (_table: string) => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                order: () => Promise.resolve({ data: rules, error: null }),
              }),
            }),
          }),
        }),
      }),
    } as any;
  }

  test("Routes to matching folder based on keyword contained in title", async () => {
    const mockClient = createMockSupabase([
      { id: "1", keyword: "Solar", folder_name: "Solar", priority: 10, match_type: "contains" },
      { id: "2", keyword: "Contractor", folder_name: "Contractor", priority: 20, match_type: "contains" },
    ]);

    const result = await resolveDriveFolder(fakeOrgId, "Residential Solar Proposal", "Details here", mockClient);
    expect(result.isFallback).toBe(false);
    expect(result.folderName).toBe("Solar");
    expect(result.matchedRuleId).toBe("1");
  });

  test("Respects priority ordering: higher priority rule wins", async () => {
    const mockClient = createMockSupabase([
      { id: "1", keyword: "Social Media", folder_name: "Social Media", priority: 10, match_type: "contains" },
      { id: "2", keyword: "Automation", folder_name: "Automation", priority: 20, match_type: "contains" },
    ]);

    // Both "Social Media" and "Automation" appear in message
    const result = await resolveDriveFolder(
      fakeOrgId,
      "Social Media Automation Strategy",
      "Automating Instagram and LinkedIn",
      mockClient,
    );
    expect(result.folderName).toBe("Social Media");
    expect(result.matchedRuleId).toBe("1");
  });

  test("Routes using content match if title does not contain keyword", async () => {
    const mockClient = createMockSupabase([
      { id: "1", keyword: "AI Bookkeeper", folder_name: "AI Bookkeeper", priority: 50, match_type: "contains" },
    ]);

    const result = await resolveDriveFolder(
      fakeOrgId,
      "Monthly Financial Audit",
      "Using the AI Bookkeeper engine for reconciling invoices.",
      mockClient,
    );
    expect(result.isFallback).toBe(false);
    expect(result.folderName).toBe("AI Bookkeeper");
  });

  test("Falls back safely to 'Robots Helper / Uncategorized' when no rules match (Spec §17)", async () => {
    const mockClient = createMockSupabase([
      { id: "1", keyword: "Solar", folder_name: "Solar", priority: 10, match_type: "contains" },
    ]);

    const result = await resolveDriveFolder(
      fakeOrgId,
      "General Team Standup Notes",
      "Daily progress updates.",
      mockClient,
    );
    expect(result.isFallback).toBe(true);
    expect(result.folderName).toBe("Robots Helper / Uncategorized");
    expect(result.matchedRuleId).toBeNull();
  });
});

describe("Module 10 Phase 3 — Server Actions Boundary Validation", () => {
  test("Rejects malformed messageId at Zod boundary without hitting database", async () => {
    const res = await saveMessageToGoogleDoc({ messageId: "invalid-uuid-string" });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe("Invalid message ID");
    }
  });

  test("Rejects empty messageId at boundary", async () => {
    const res = await saveMessageToGoogleDoc({ messageId: "" });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe("Invalid message ID");
    }
  });

  test("getMessageSavedStatus returns saved: false for non-uuid input", async () => {
    const res = await getMessageSavedStatus("not-a-uuid");
    expect(res.saved).toBe(false);
  });

  test("getDriveSavePreview rejects invalid messageId", async () => {
    const res = await getDriveSavePreview("malformed-id");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe("Invalid message ID format.");
    }
  });

  test("Rejects unauthenticated caller attempting to save a valid message ID", async () => {
    const validUuid = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d";
    const res = await saveMessageToGoogleDoc({ messageId: validUuid });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe("You must be signed in to save documents.");
    }
  });

  test("getDriveSavePreview rejects unauthenticated caller for valid message ID", async () => {
    const validUuid = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d";
    const res = await getDriveSavePreview(validUuid);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe("You must be signed in to access chat documents.");
    }
  });

  test("Rejects signed-in user without chat.save_to_drive permission (Spec §3)", async () => {
    mockAccessState = {
      kind: "allowed",
      viewer: { userId: "user-1", email: "user@test.com", fullName: "Test User", avatarUrl: null },
      membership: {
        memberId: "mem-1",
        orgId: "00000000-0000-0000-0000-000000000001",
        orgName: "Test Org",
        role: "team_member",
        permissions: ["teams.create"], // Does NOT have chat.save_to_drive
      },
    };

    const validUuid = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d";
    const res = await saveMessageToGoogleDoc({ messageId: validUuid });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain("You do not have permission to save messages to Google Drive");
    }
  });

  test("Primary Admin bypasses permission check and reaches message lookup (Spec §3)", async () => {
    mockAccessState = {
      kind: "allowed",
      viewer: { userId: "horace-1", email: "horace@test.com", fullName: "Horace", avatarUrl: null },
      membership: {
        memberId: "mem-horace",
        orgId: "00000000-0000-0000-0000-000000000001",
        orgName: "Robots Helper",
        role: "primary_admin",
        permissions: [], // Even if permissions array is empty, role = primary_admin is granted
      },
    };

    const validUuid = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d";
    const res = await saveMessageToGoogleDoc({ messageId: validUuid });
    // Fails on message lookup since no mock DB table, NOT permission error!
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).not.toContain("You do not have permission");
      expect(res.error).toBe("Message could not be found or has been deleted.");
    }
  });

  test("Member with explicit chat.save_to_drive permission passes authorization gate", async () => {
    mockAccessState = {
      kind: "allowed",
      viewer: { userId: "user-2", email: "agent@test.com", fullName: "Agent", avatarUrl: null },
      membership: {
        memberId: "mem-2",
        orgId: "00000000-0000-0000-0000-000000000001",
        orgName: "Robots Helper",
        role: "team_member",
        permissions: ["chat.save_to_drive"],
      },
    };

    const validUuid = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d";
    const res = await saveMessageToGoogleDoc({ messageId: validUuid });
    // Fails on message lookup, NOT permission error!
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).not.toContain("You do not have permission");
      expect(res.error).toBe("Message could not be found or has been deleted.");
    }
  });
});


