# Drive OAuth investigation — October 14, 2026

Status: configuration issue remains unresolved; targeted normalization and diagnostics prepared for production verification. No claim of a successful live document save.

## Evidence supplied by Rommel

- Initial production refresh exchange: HTTP 400 invalid_grant, token expired or revoked.
- OAuth project Audience: In production. Current screenshots do not prove why the earlier token became invalid.
- Replacement OAuth Playground refresh exchange: HTTP 200, Drive scope granted, using the custom client. This establishes that the combination in Playground worked at the time of the screenshot.
- After environment rotations and redeployment: HTTP 401 invalid_client, OAuth client not found. This is a different failure hidden behind the previous generic app message.
- A further update/redeployment still returned invalid_client. The current deployed client ID/secret combination has not been read back or verified.

No credential values or screenshot contents are stored in this record. Do not change scopes or issue more tokens based only on the generic message. Playground Step 3 is unnecessary for refreshing the token.

## Targeted change

lib/storage/drive.ts trims surrounding whitespace from the three OAuth environment values before exchange. The request explicitly uses no-store. This can correct accidental whitespace but is not asserted to be the cause of the reported invalid_client response.

Failed exchanges now log a structured diagnostic with version 1, recognized Google error code, the public OAuth client ID only when it matches the expected client-ID format, format/length metadata, boolean whitespace-normalization flags and the deployment commit. Secrets, refresh/access tokens, their fingerprints and raw response bodies are excluded. A malformed value in the client-ID field is redacted, preventing a secret pasted into the wrong field from being logged.

The app now reports invalid_client and invalid_grant distinctly. No new API route, permissions, scopes, user records, schema, folder routing or conferencing logic is introduced. Existing service-account fallback and the successful-token cache remain.

## Verification

35/35 focused tests PASS: 10 OAuth exchange/configuration/diagnostic cases plus 25 existing Module 10 unit cases. Tests cover request normalization, secret-safe diagnostics, malformed/non-JSON responses, missing access tokens and recovery after failed exchanges. Requests are mocked; no file or production credential is created by these tests.

Production build including TypeScript: PASS. Scoped zero-warning ESLint: PASS. See drive-oauth-diagnostic-tests.txt and drive-oauth-diagnostic-build.txt.

## Next live check

After this application commit is deployed, retry Save to Google Drive once. If rejected, inspect the new `[drive] refresh token exchange failed` diagnostic and compare its public clientId with the full client ID in the successful Playground configuration. Confirm diagnosticVersion 1 and deploymentCommit are present before changing any more values.

If the IDs differ or format is invalid, correct only the Production client-ID value and redeploy. If the ID matches and invalid_client remains, the deployed secret must be checked against the matching Playground secret; verify the actual current Production deployment and environment scope. A live successful save and opened document are still required to close the issue.
