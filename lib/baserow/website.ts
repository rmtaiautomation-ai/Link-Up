import "server-only";
import { profileUrl } from "./profile-web";

/** Prefer the explicit Website field. A bare Website Domain can supply the
 * missing HTTPS address, but never credentials, a path, port or query string.
 * DNS/address, redirect, robots and TLS checks still run in the profile reader.
 */
export function companyWebsite(website: string | null, domain: string | null): string | null {
  const explicit = website?.trim();
  if (explicit) return explicit;
  const hostname = domain?.trim().toLowerCase();
  if (!hostname || hostname.length > 253 || !hostname.split(".").every(label =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  try { return profileUrl(`https://${hostname}`).href; } catch { return null; }
}
