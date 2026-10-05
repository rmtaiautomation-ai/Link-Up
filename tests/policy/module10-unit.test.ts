import { describe, expect, test, vi, beforeEach } from "vitest";
import {
  detectDocumentTitle,
  sanitizeDocTitle,
  formatDocFooter,
} from "@/lib/chat/drive-title";
import { resolveDriveFolder, createGoogleDoc } from "@/lib/chat/drive-docs";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/storage/drive", () => ({
  isDriveConfigured: vi.fn(() => true),
  getDriveAccessToken: vi.fn(() => Promise.resolve("mock-service-access-token")),
  getDriveRootFolderId: vi.fn(() => "mock-root-drive-folder-id"),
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

let capturedFetchRequests: Array<{ url: string; options: any }> = [];
beforeEach(() => {
  capturedFetchRequests = [];
  global.fetch = vi.fn(async (url: any, options: any) => {
    capturedFetchRequests.push({ url: String(url), options });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: "mock-doc-12345",
        name: "Test Doc",
        mimeType: "application/vnd.google-apps.document",
        webViewLink: "https://docs.google.com/document/d/mock-doc-12345/edit",
      }),
      text: async () => JSON.stringify({ id: "mock-doc-12345" }),
    } as any;
  });
});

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

  test("Preserves special characters in Google Doc titles exactly when identifiable (Spec §11)", () => {
    const raw = `Solar / HVAC: "Master Proposal" <2026> | Draft?* & Notes`;
    const sanitized = sanitizeDocTitle(raw);
    expect(sanitized).toBe(`Solar / HVAC: "Master Proposal" <2026> | Draft?* & Notes`);
    expect(sanitized).toContain("/");
    expect(sanitized).toContain(":");
    expect(sanitized).toContain('"');
    expect(sanitized).toContain("<");
    expect(sanitized).toContain(">");
    expect(sanitized).toContain("|");
    expect(sanitized).toContain("?");
    expect(sanitized).toContain("*");
    expect(sanitized).toContain("&");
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

describe("Module 10 Phase 2 — Document Footer Formatting & Optional Behavior (Spec §25)", () => {
  test("Appends standardized source footer with user name and date", () => {
    const testDate = new Date("2026-10-01T14:30:00Z");
    const footer = formatDocFooter("Horace", testDate);
    expect(footer).toContain("---");
    expect(footer).toContain("Source: Robots Helper Chat");
    expect(footer).toContain("Saved by: Horace");
    expect(footer).toContain("Saved:");
  });

  test("createGoogleDoc appends footer when includeFooter is true or omitted", async () => {
    const res = await createGoogleDoc({
      title: "Doc with Footer",
      body: "Important message body here.",
      saverName: "Horace",
      folderId: "mock-folder-123",
      includeFooter: true,
    });
    expect(res.fileId).toBe("mock-doc-12345");

    const uploadReq = capturedFetchRequests.find((r) => r.url.includes("uploadType=multipart"));
    expect(uploadReq).toBeDefined();

    const decoded = new TextDecoder().decode(uploadReq!.options.body);
    expect(decoded).toContain("Important message body here.");
    expect(decoded).toContain("Source: Robots Helper Chat");
    expect(decoded).toContain("Saved by: Horace");
  });

  test("createGoogleDoc omits footer when includeFooter is false, preserving exact body end", async () => {
    const rawBody = "This message should NOT have any footer appended at all.";
    const res = await createGoogleDoc({
      title: "Doc without Footer",
      body: rawBody,
      saverName: "Horace",
      folderId: "mock-folder-123",
      includeFooter: false,
    });
    expect(res.fileId).toBe("mock-doc-12345");

    const uploadReq = capturedFetchRequests.find((r) => r.url.includes("uploadType=multipart"));
    expect(uploadReq).toBeDefined();

    const decoded = new TextDecoder().decode(uploadReq!.options.body);
    expect(decoded).toContain(rawBody);
    expect(decoded).not.toContain("Source: Robots Helper Chat");
    expect(decoded).not.toContain("Saved by:");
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
      from: () => ({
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

  test("Routes Robots Helper messages to 'Robots Helper' folder based on content or title (Spec §14-§19)", async () => {
    const mockClient = createMockSupabase([
      { id: "1", keyword: "Robots Helper", folder_name: "Robots Helper", priority: 50, match_type: "contains" },
    ]);

    const result = await resolveDriveFolder(
      fakeOrgId,
      "Internal Company Architecture",
      "Core standards for Robots Helper platform components.",
      mockClient,
    );
    expect(result.isFallback).toBe(false);
    expect(result.folderName).toBe("Robots Helper");
    expect(result.matchedRuleId).toBe("1");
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

describe("Module 10 Phase 4 — Google Drive Security & Privacy Guarantees", () => {
  test("Newly created Google Docs are private: no public link, no 'anyone' permissions, isolated to target parent folder", async () => {
    await createGoogleDoc({
      title: "Confidential Internal Strategy",
      body: "Company private business notes.",
      saverName: "Horace",
      folderId: "secure-parent-folder-id",
    });

    // 1. Exactly one upload request was made to Drive v3
    expect(capturedFetchRequests.length).toBe(1);
    const req = capturedFetchRequests[0]!;
    expect(req.url).toContain("uploadType=multipart");

    // 2. Inspect multipart metadata
    const decoded = new TextDecoder().decode(req.options.body);
    const jsonPartMatch = decoded.match(/\{[\s\S]*?\}/);
    expect(jsonPartMatch).toBeDefined();

    const metadata = JSON.parse(jsonPartMatch![0]);
    // Inherits parents only
    expect(metadata.parents).toEqual(["secure-parent-folder-id"]);
    expect(metadata.mimeType).toBe("application/vnd.google-apps.document");

    // 3. Strictly verify NO public sharing or 'anyone' permissions requested
    expect(metadata.role).toBeUndefined();
    expect(metadata.type).toBeUndefined();
    expect(decoded).not.toContain('"anyone"');
    expect(decoded).not.toContain('"anyoneWithLink"');
    expect(decoded).not.toContain('"reader"');

    // 4. Verify no subsequent permission granting API calls were made
    const permissionCalls = capturedFetchRequests.filter((r) => r.url.includes("/permissions"));
    expect(permissionCalls.length).toBe(0);
  });
});

describe("Module 10 Phase 5 — End-to-End Formatting Preservation (Spec §6, §24)", () => {
  test("Preserves paragraphs, headings, bullets, and basic formatting verbatim in Google Doc multipart payload", async () => {
    const complexFormattedBody = `# 1. Master Sales Architecture

## Key Objectives
This document establishes the official SOP for lead handling.

### Core Requirements:
- 15-minute SLA on initial outreach
- Full transcript review before handoff
- Net metering analysis attached to proposal

### Step-by-Step Workflow:
1. Verify homeowner qualification
2. Schedule 30-min discovery call
3. Dispatch calendar invite with room link

**Note:** Any exceptions require manager sign-off.
*Confidential — For Internal Use Only*`;

    await createGoogleDoc({
      title: "Master Sales Architecture",
      body: complexFormattedBody,
      saverName: "Horace",
      folderId: "mock-folder-123",
      includeFooter: false,
    });

    const uploadReq = capturedFetchRequests.find((r) => r.url.includes("uploadType=multipart"));
    expect(uploadReq).toBeDefined();

    const decoded = new TextDecoder().decode(uploadReq!.options.body);

    // Verify all formatting elements are preserved byte-for-byte in the payload:
    expect(decoded).toContain("# 1. Master Sales Architecture");
    expect(decoded).toContain("## Key Objectives");
    expect(decoded).toContain("### Core Requirements:");
    expect(decoded).toContain("- 15-minute SLA on initial outreach");
    expect(decoded).toContain("- Full transcript review before handoff");
    expect(decoded).toContain("- Net metering analysis attached to proposal");
    expect(decoded).toContain("### Step-by-Step Workflow:");
    expect(decoded).toContain("1. Verify homeowner qualification");
    expect(decoded).toContain("2. Schedule 30-min discovery call");
    expect(decoded).toContain("3. Dispatch calendar invite with room link");
    expect(decoded).toContain("**Note:** Any exceptions require manager sign-off.");
    expect(decoded).toContain("*Confidential — For Internal Use Only*");
    // Multi-line blank lines / paragraphs preserved
    expect(decoded).toContain("\n\n## Key Objectives\n");
    expect(decoded).toContain("\n\n### Core Requirements:\n");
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


