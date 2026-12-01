import {
  decryptPortalCredentials,
  encryptPortalCredentials,
} from "@/lib/integrations/portals/crypto";

/**
 * Encrypt Meta access tokens at rest (AES-256-GCM via PORTAL_CREDENTIALS_KEY).
 * Legacy Phase 8 rows used bare base64 — still readable for migration.
 */
export function encryptMetaToken(token: string): string {
  return encryptPortalCredentials({ access_token: token });
}

export function decryptMetaToken(payload: string | null | undefined): string | null {
  if (!payload) return null;
  if (payload.startsWith("v1:")) {
    const data = decryptPortalCredentials(payload);
    return data?.access_token || null;
  }
  // Legacy base64 (Phase 8 demo) — never preferred for new writes
  try {
    const decoded = Buffer.from(payload, "base64").toString("utf8");
    if (decoded && decoded.length > 8) return decoded;
  } catch {
    /* ignore */
  }
  return null;
}

export function hintMetaToken(token: string): string {
  if (token.length < 8) return "****";
  return `${token.slice(0, 4)}…${token.slice(-4)}`;
}
