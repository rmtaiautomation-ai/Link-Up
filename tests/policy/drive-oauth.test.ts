import { afterEach, beforeEach, expect, test, vi } from "vitest";

const clientId = "123456789-qa-client.apps.googleusercontent.com";
const clientSecret = "qa-private-client-secret";
const refreshToken = "qa-private-refresh-token";
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_ID", clientId);
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_SECRET", clientSecret);
  vi.stubEnv("GOOGLE_DRIVE_REFRESH_TOKEN", refreshToken);
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_EMAIL", "");
  vi.stubEnv("GOOGLE_DRIVE_PRIVATE_KEY", "");
  vi.stubEnv("GOOGLE_DRIVE_FOLDER_ID", "qa-folder");
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "qa-deployment");
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("refresh credentials are exchanged with surrounding copy/paste whitespace removed", async () => {
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_ID", `  ${clientId}\r\n`);
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_SECRET", `\n${clientSecret} `);
  vi.stubEnv("GOOGLE_DRIVE_REFRESH_TOKEN", `${refreshToken}\n`);
  fetchMock.mockResolvedValue(Response.json({ access_token: "qa-access-token" }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  expect(await getDriveAccessToken()).toBe("qa-access-token");
  const [url, request] = fetchMock.mock.calls[0]!;
  expect(url).toBe("https://oauth2.googleapis.com/token");
  expect(request).toMatchObject({ method: "POST", cache: "no-store" });
  expect(Object.fromEntries(request.body as URLSearchParams)).toEqual({
    client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token",
  });
  expect(console.error).not.toHaveBeenCalled();
});

test("invalid_client identifies the deployed public client and never logs secret/token or raw response", async () => {
  fetchMock.mockResolvedValue(Response.json({ error: "invalid_client", error_description: `Untrusted ${clientSecret} ${refreshToken}` }, { status: 401 }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  await expect(getDriveAccessToken()).rejects.toThrow("configured OAuth client (invalid_client)");
  expect(console.error).toHaveBeenCalledWith("[drive] refresh token exchange failed:", 401,
    expect.objectContaining({ diagnosticVersion: 1, errorCode: "invalid_client", clientId,
      clientIdFormatValid: true, deploymentCommit: "qa-deployment" }));
  const logs = JSON.stringify(vi.mocked(console.error).mock.calls);
  expect(logs).not.toContain(clientSecret);
  expect(logs).not.toContain(refreshToken);
  expect(logs).not.toContain("Untrusted");
});

test("invalid_grant is distinguishable from a client-configuration rejection", async () => {
  fetchMock.mockResolvedValue(Response.json({ error: "invalid_grant" }, { status: 400 }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  await expect(getDriveAccessToken()).rejects.toThrow("refresh token (invalid_grant)");
});

test("failed exchanges are not cached and the next valid response can recover", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ error: "invalid_client" }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ access_token: "qa-recovered-access" }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  await expect(getDriveAccessToken()).rejects.toThrow("invalid_client");
  expect(await getDriveAccessToken()).toBe("qa-recovered-access");
  expect(await getDriveAccessToken()).toBe("qa-recovered-access");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("a secret mistakenly pasted into the client ID field cannot appear in diagnostics", async () => {
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_ID", clientSecret);
  fetchMock.mockResolvedValue(Response.json({ error: "invalid_client" }, { status: 401 }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  await expect(getDriveAccessToken()).rejects.toThrow("invalid_client");
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(clientSecret);
  expect(console.error).toHaveBeenCalledWith(expect.any(String), 401,
    expect.objectContaining({ clientIdFormatValid: false, clientId: "[invalid client ID format]" }));
});

test("whitespace diagnostics report normalization without disclosing credential values", async () => {
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_SECRET", ` ${clientSecret}\n`);
  fetchMock.mockResolvedValue(Response.json({ error: "invalid_client" }, { status: 401 }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  await expect(getDriveAccessToken()).rejects.toThrow("invalid_client");
  expect(console.error).toHaveBeenCalledWith(expect.any(String), 401, expect.objectContaining({
    whitespaceTrimmed: { clientId: false, clientSecret: true, refreshToken: false },
  }));
});

test.each(["unexpected_secret_error", "non_json"])("an unrecognized %s response does not leak response data", async (kind) => {
  fetchMock.mockResolvedValue(kind === "non_json" ? new Response(clientSecret, { status: 502 })
    : Response.json({ error: clientSecret }, { status: 400 }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  await expect(getDriveAccessToken()).rejects.toThrow("Failed to authenticate");
  const logs = JSON.stringify(vi.mocked(console.error).mock.calls);
  expect(logs).toContain("unknown_error");
  expect(logs).not.toContain(clientSecret);
});

test("a success response missing an access token cannot be returned or cached", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ token_type: "Bearer" }))
    .mockResolvedValueOnce(Response.json({ access_token: "qa-recovered-access" }));
  const { getDriveAccessToken } = await import("@/lib/storage/drive");
  await expect(getDriveAccessToken()).rejects.toThrow("did not return a usable access token");
  expect(await getDriveAccessToken()).toBe("qa-recovered-access");
});

test("blank OAuth credentials do not count as a configured Drive connection", async () => {
  vi.stubEnv("GOOGLE_DRIVE_CLIENT_SECRET", " \n");
  const { isDriveConfigured, getDriveAccessToken } = await import("@/lib/storage/drive");
  expect(isDriveConfigured()).toBe(false);
  await expect(getDriveAccessToken()).rejects.toThrow("credentials are not configured");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("OAuth-only configured attachments upload without requiring a service-account key", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ access_token: "qa-access-token" }))
    .mockResolvedValueOnce(Response.json({ id: "qa-file", name: "notes.txt", mimeType: "text/plain" }));
  const { uploadToDrive } = await import("@/lib/storage/drive");
  expect(await uploadToDrive(new Blob(["QA attachment"]), "notes.txt", "text/plain"))
    .toEqual({ fileId: "qa-file", name: "notes.txt", mimeType: "text/plain" });
  const [url, request] = fetchMock.mock.calls[1]!;
  expect(url).toContain("uploadType=multipart");
  expect(new TextDecoder().decode(request.body as Uint8Array)).toContain('"parents":["qa-folder"]');
});

test.each([403, 500])("provider upload failure %s rejects rather than returning a phantom file", async (status) => {
  fetchMock.mockResolvedValueOnce(Response.json({ access_token: "qa-access-token" }))
    .mockResolvedValueOnce(Response.json({ error: { code: status } }, { status }));
  const { uploadToDrive } = await import("@/lib/storage/drive");
  await expect(uploadToDrive(new Blob(["QA attachment"]), "notes.txt", "text/plain"))
    .rejects.toThrow("Failed to upload file");
});

test.each([403, 404, 500])("provider inaccessible file %s is never streamed as success", async (status) => {
  fetchMock.mockResolvedValueOnce(Response.json({ access_token: "qa-access-token" }))
    .mockResolvedValueOnce(Response.json({ error: { code: status } }, { status }));
  const { streamFromDrive } = await import("@/lib/storage/drive");
  await expect(streamFromDrive("qa-file")).rejects.toThrow("Failed to stream file");
});

test("provider network failure rejects the upload", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ access_token: "qa-access-token" }))
    .mockRejectedValueOnce(new TypeError("fetch failed"));
  const { uploadToDrive } = await import("@/lib/storage/drive");
  await expect(uploadToDrive(new Blob(["QA"]), "notes.txt", "text/plain")).rejects.toThrow("fetch failed");
});
