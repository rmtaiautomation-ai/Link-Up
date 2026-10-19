/**
 * Google Drive storage adapter — Module 5.
 *
 * Uses configured OAuth refresh credentials, or a Service Account when OAuth
 * credentials are absent. The authorized identity needs edit access to the
 * target folder specified by GOOGLE_DRIVE_FOLDER_ID.
 *
 * When credentials are not configured (local dev without cloud access, CI),
 * this module's exported functions are never called — the storage adapter
 * (lib/storage/index.ts) falls back to Supabase Storage instead.
 *
 * This file carries "server-only" because it reads the private key from
 * process.env and must never be bundled into the browser.
 */
import "server-only";

// ---------------------------------------------------------------------------
// Credentials — read once, cached for the process lifetime
// ---------------------------------------------------------------------------

type DriveCredentials = {
  clientEmail: string;
  privateKey: string;
  folderId: string;
};

let _creds: DriveCredentials | null | undefined;

function getCredentials(): DriveCredentials | null {
  if (_creds !== undefined) return _creds;

  const clientEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY;
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

  if (!clientEmail || !privateKey || !folderId) {
    _creds = null;
    return null;
  }

  _creds = {
    clientEmail,
    // Environment variables encode newlines as literal \n — restore them so the
    // PEM structure is valid for the Web Crypto API.
    privateKey: privateKey.replace(/\\n/g, "\n"),
    folderId,
  };
  return _creds;
}

/** Returns true when Google Drive credentials (either Refresh Token or Service Account) are present. */
export function isDriveConfigured(): boolean {
  const folderId = getDriveRootFolderId();
  if (!folderId) return false;
  if (
    process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim() &&
    process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() &&
    process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim()
  ) {
    return true;
  }
  return getCredentials() !== null;
}

/** Returns configured root Google Drive folder ID, if any. */
export function getDriveRootFolderId(): string | null {
  return process.env.GOOGLE_DRIVE_FOLDER_ID ?? getCredentials()?.folderId ?? null;
}

// ---------------------------------------------------------------------------
// JWT creation — pure Web Crypto, no external dependency
// ---------------------------------------------------------------------------

function base64url(input: Uint8Array): string {
  let binary = "";
  for (const byte of input) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function strToUint8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

/**
 * Exchanges the configured refresh token, or signs a service-account assertion.
 */
async function getAccessToken(): Promise<string> {
  const rawRefreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN;
  const rawClientId = process.env.GOOGLE_DRIVE_CLIENT_ID;
  const rawClientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET;
  // Copy/pasted environment values may contain trailing spaces or newlines.
  const refreshToken = rawRefreshToken?.trim();
  const clientId = rawClientId?.trim();
  const clientSecret = rawClientSecret?.trim();

  if (refreshToken && clientId && clientSecret) {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
    if (!res.ok) {
      const body: unknown = await res.json().catch(() => null);
      const code = body && typeof body === "object" && "error" in body ? body.error : null;
      const errorCode = typeof code === "string" && ["invalid_client", "invalid_grant", "invalid_scope",
        "unauthorized_client", "unsupported_grant_type", "temporarily_unavailable", "access_denied"].includes(code)
        ? code : "unknown_error";
      const clientIdFormatValid = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId);
      // The OAuth client ID is public. Do not log secrets/tokens, their hashes,
      // raw request/response bodies, or malformed values placed in the ID field.
      console.error("[drive] refresh token exchange failed:", res.status, {
        diagnosticVersion: 1,
        errorCode,
        clientId: clientIdFormatValid ? clientId : "[invalid client ID format]",
        clientIdFormatValid,
        clientIdLength: clientId.length,
        whitespaceTrimmed: {
          clientId: rawClientId !== clientId,
          clientSecret: rawClientSecret !== clientSecret,
          refreshToken: rawRefreshToken !== refreshToken,
        },
        deploymentCommit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
      });
      if (errorCode === "invalid_client") {
        throw new Error("Google Drive rejected the configured OAuth client (invalid_client). An administrator must check the deployed Drive client ID and matching secret.");
      }
      if (errorCode === "invalid_grant") {
        throw new Error("Google Drive rejected the refresh token (invalid_grant). An administrator must check that the token is valid and belongs to the configured Drive OAuth client.");
      }
      throw new Error("Failed to authenticate with Google Drive using refresh token.");
    }
    const data = (await res.json()) as { access_token: string };
    if (typeof data.access_token !== "string" || !data.access_token.trim()) {
      throw new Error("Google Drive did not return a usable access token. Please try again.");
    }
    return data.access_token;
  }

  const creds = getCredentials();
  if (!creds) throw new Error("Google Drive credentials are not configured.");

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: creds.clientEmail,
    scope: "https://www.googleapis.com/auth/drive.file",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };

  const headerB64 = base64url(strToUint8(JSON.stringify(header)));
  const payloadB64 = base64url(strToUint8(JSON.stringify(payload)));
  const unsigned = `${headerB64}.${payloadB64}`;

  // Import the PEM private key
  const pemBody = creds.privateKey
    .replace(/-----BEGIN (RSA )?PRIVATE KEY-----/g, "")
    .replace(/-----END (RSA )?PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const keyBuffer = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBuffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    // @ts-expect-error - BufferSource DOM type mismatch in Node/Edge envs
    strToUint8(unsigned),
  );
  const signatureB64 = base64url(new Uint8Array(signature));
  const jwt = `${unsigned}.${signatureB64}`;

  // Exchange the JWT for an access token
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    console.error("[drive] token exchange failed:", tokenRes.status, body);
    throw new Error("Failed to authenticate with Google Drive.");
  }

  const tokenData = (await tokenRes.json()) as { access_token: string };
  return tokenData.access_token;
}

// Cache the token until near expiry
let _cachedToken: { token: string; expiresAt: number } | null = null;

async function token(): Promise<string> {
  if (_cachedToken && Date.now() < _cachedToken.expiresAt) {
    return _cachedToken.token;
  }
  const t = await getAccessToken();
  // Expire 5 minutes early to avoid edge-case failures
  _cachedToken = { token: t, expiresAt: Date.now() + 55 * 60_000 };
  return t;
}

/** Returns a valid Google Drive API access token. */
export async function getDriveAccessToken(): Promise<string> {
  return token();
}

// ---------------------------------------------------------------------------
// Drive operations
// ---------------------------------------------------------------------------

export type DriveUploadResult = {
  fileId: string;
  name: string;
  mimeType: string;
};

/**
 * Uploads a file to the configured Google Drive folder.
 *
 * Uses the multipart upload endpoint so metadata and content travel in one
 * request. The file is created inside `GOOGLE_DRIVE_FOLDER_ID` and is not
 * shared publicly — only the service account can read it.
 */
export async function uploadToDrive(
  file: Blob | Buffer,
  fileName: string,
  mimeType: string,
): Promise<DriveUploadResult> {
  const folderId = getDriveRootFolderId();
  if (!folderId || !isDriveConfigured()) throw new Error("Google Drive credentials are not configured.");

  const accessToken = await token();
  const boundary = `----DriveUpload${Date.now()}`;

  const metadata = JSON.stringify({
    name: fileName,
    parents: [folderId],
  });

  // Build multipart body
  const fileBytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file;

  const parts = [
    `--${boundary}\r\n`,
    "Content-Type: application/json; charset=UTF-8\r\n\r\n",
    metadata,
    `\r\n--${boundary}\r\n`,
    `Content-Type: ${mimeType}\r\n\r\n`,
  ];
  const preamble = new TextEncoder().encode(parts.join(""));
  const postamble = new TextEncoder().encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(preamble.length + fileBytes.length + postamble.length);
  body.set(preamble, 0);
  body.set(fileBytes, preamble.length);
  body.set(postamble, preamble.length + fileBytes.length);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType",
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
    console.error("[drive] upload failed:", res.status, errBody);
    throw new Error("Failed to upload file to Google Drive.");
  }

  const data = (await res.json()) as { id: string; name: string; mimeType: string };
  return { fileId: data.id, name: data.name, mimeType: data.mimeType };
}

/**
 * Streams a file from Google Drive. Returns a Response whose body is the raw
 * file content — the caller can pipe this directly to the end user.
 */
export async function streamFromDrive(fileId: string): Promise<Response> {
  const accessToken = await token();

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    console.error("[drive] stream failed:", res.status);
    throw new Error("Failed to stream file from Google Drive.");
  }

  return res;
}

/**
 * Fetches file metadata (name, mimeType, size) from Google Drive.
 */
export async function getDriveFileMetadata(
  fileId: string,
): Promise<{ name: string; mimeType: string; size: number }> {
  const accessToken = await token();

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?fields=name,mimeType,size`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );

  if (!res.ok) {
    throw new Error("Failed to get file metadata from Google Drive.");
  }

  const data = (await res.json()) as { name: string; mimeType: string; size: string };
  return { name: data.name, mimeType: data.mimeType, size: parseInt(data.size, 10) };
}

/**
 * Deletes a file from Google Drive. Used only for cleanup when an upload
 * succeeds but the subsequent database insert fails — never exposed to users.
 */
export async function deleteFromDrive(fileId: string): Promise<void> {
  const accessToken = await token();

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok && res.status !== 404) {
    console.error("[drive] delete failed:", res.status);
  }
}
