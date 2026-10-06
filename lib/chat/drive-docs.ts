import "server-only";


import {
  isDriveConfigured,
  getDriveAccessToken,
  getDriveRootFolderId,
} from "@/lib/storage/drive";
import {
  detectDocumentTitle,
  sanitizeDocTitle,
  formatDocFooter,
  type DetectedTitleResult,
} from "./drive-title";
import type { SupabaseClient } from "@supabase/supabase-js";

export { detectDocumentTitle, sanitizeDocTitle, formatDocFooter };
export type { DetectedTitleResult };

export type ResolvedFolderResult = {
  folderName: string;
  folderId?: string | null;
  matchedRuleId?: string | null;
  isFallback: boolean;
};

export type CreateDocParams = {
  title: string;
  body: string;
  saverName: string;
  folderName?: string;
  folderId?: string | null;
  savedAt?: Date;
  includeFooter?: boolean;
};

export type CreateDocResult = {
  fileId: string;
  name: string;
  folderName: string;
  folderId: string;
  webViewLink: string;
  editUrl: string;
};

/**
 * Resolves destination folder in Google Drive based on deterministic routing rules (§14-§19).
 * Priority: Exact phrase match > Starts with match > Keyword contains match > Safe fallback.
 */
export async function resolveDriveFolder(
  orgId: string,
  title: string,
  content: string,
  supabaseClient?: SupabaseClient,
): Promise<ResolvedFolderResult> {
  const FALLBACK_FOLDER = "Robots Helper / Uncategorized";
  const supabase =
    supabaseClient ??
    (await (async () => {
      const { createClient } = await import("@/lib/supabase/server");
      return createClient();
    })());

  const { data: rules, error } = await supabase
    .from("drive_routing_rules")
    .select("id, keyword, folder_name, folder_id, priority, match_type")
    .eq("org_id", orgId)
    .eq("is_active", true)
    .order("priority", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !rules || rules.length === 0) {
    return {
      folderName: FALLBACK_FOLDER,
      folderId: null,
      matchedRuleId: null,
      isFallback: true,
    };
  }

  const normTitle = (title ?? "").trim().toLowerCase();
  const normContent = (content ?? "").trim().toLowerCase();

  for (const rule of rules) {
    const kw = (rule.keyword ?? "").trim().toLowerCase();
    if (!kw) continue;

    let matched = false;

    if (rule.match_type === "exact") {
      matched = normTitle === kw;
    } else if (rule.match_type === "starts_with") {
      matched = normTitle.startsWith(kw);
    } else if (rule.match_type === "contains") {
      // Check title first, then message body content
      matched = normTitle.includes(kw) || normContent.includes(kw);
    }

    if (matched) {
      return {
        folderName: rule.folder_name,
        folderId: rule.folder_id ?? null,
        matchedRuleId: rule.id,
        isFallback: false,
      };
    }
  }

  return {
    folderName: FALLBACK_FOLDER,
    folderId: null,
    matchedRuleId: null,
    isFallback: true,
  };
}

/**
 * Locates an existing folder by name inside the given parent folder in Google Drive,
 * or creates a new folder if it doesn't already exist (§16).
 */
export async function getOrCreateDriveFolder(
  folderName: string,
  parentFolderId?: string | null,
): Promise<{ folderId: string; folderName: string }> {
  if (!isDriveConfigured()) {
    throw new Error("Google Drive credentials are not configured.");
  }

  const rootParent = parentFolderId || getDriveRootFolderId();
  if (!rootParent) {
    throw new Error("Target Google Drive root folder ID is not configured.");
  }

  const accessToken = await getDriveAccessToken();
  const escapedName = folderName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = `mimeType = 'application/vnd.google-apps.folder' and '${rootParent}' in parents and name = '${escapedName}' and trashed = false`;

  // Search for existing folder
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!searchRes.ok) {
    const errBody = await searchRes.text();
    console.error("[drive-docs] folder search failed:", searchRes.status, errBody);
    throw new Error("Failed to search for target Google Drive folder.");
  }

  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0 && searchData.files[0]?.id) {
    return {
      folderId: searchData.files[0].id,
      folderName,
    };
  }

  // Create new folder
  const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name&supportsAllDrives=true", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootParent],
    }),
  });

  if (!createRes.ok) {
    const errBody = await createRes.text();
    console.error("[drive-docs] folder creation failed:", createRes.status, errBody);
    throw new Error("Failed to create target Google Drive folder.");
  }

  const createdData = (await createRes.json()) as { id: string; name: string };
  return {
    folderId: createdData.id,
    folderName,
  };
}

/**
 * Creates a native Google Doc in Google Drive from the chat text (§12, §13, §25).
 * Uses Google Drive API v3 multipart upload with `mimeType: "application/vnd.google-apps.document"`
 * and `Content-Type: text/plain; charset=UTF-8`.
 * Appends standard source information footer.
 */
export async function createGoogleDoc(params: CreateDocParams): Promise<CreateDocResult> {
  if (!isDriveConfigured()) {
    throw new Error("Google Drive credentials are not configured in environment variables.");
  }

  const accessToken = await getDriveAccessToken();
  const sanitizedTitle = sanitizeDocTitle(params.title) || "Chat Document";

  // Determine target folder
  let targetFolderId = params.folderId;
  const targetFolderName = params.folderName || "Robots Helper / Uncategorized";

  if (!targetFolderId) {
    const resolved = await getOrCreateDriveFolder(targetFolderName);
    targetFolderId = resolved.folderId;
  }

  // Assemble document content with optional source metadata footer (§25)
  const shouldIncludeFooter = params.includeFooter !== false;
  const footer = shouldIncludeFooter ? formatDocFooter(params.saverName, params.savedAt) : "";
  const fullContent = `${params.body}${footer}`;

  // Build multipart upload payload
  const boundary = `----DriveDocUpload${Date.now()}`;
  const metadata = JSON.stringify({
    name: sanitizedTitle,
    mimeType: "application/vnd.google-apps.document",
    parents: [targetFolderId],
  });

  const contentBytes = new TextEncoder().encode(fullContent);

  const parts = [
    `--${boundary}\r\n`,
    "Content-Type: application/json; charset=UTF-8\r\n\r\n",
    metadata,
    `\r\n--${boundary}\r\n`,
    "Content-Type: text/plain; charset=UTF-8\r\n\r\n",
  ];

  const preamble = new TextEncoder().encode(parts.join(""));
  const postamble = new TextEncoder().encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(preamble.length + contentBytes.length + postamble.length);
  body.set(preamble, 0);
  body.set(contentBytes, preamble.length);
  body.set(postamble, preamble.length + contentBytes.length);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink&supportsAllDrives=true",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );

  if (!res.ok) {
    const errBody = await res.text();
    console.error("[drive-docs] document creation failed:", res.status, errBody);
    throw new Error("Failed to create Google Doc in Google Drive.");
  }

  const data = (await res.json()) as {
    id: string;
    name: string;
    mimeType: string;
    webViewLink?: string;
  };

  const editUrl = `https://docs.google.com/document/d/${data.id}/edit`;

  return {
    fileId: data.id,
    name: data.name,
    folderName: targetFolderName,
    folderId: targetFolderId,
    webViewLink: data.webViewLink || editUrl,
    editUrl,
  };
}
