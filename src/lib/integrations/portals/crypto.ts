import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** Public, repo-visible fallback. Only ever used to decrypt legacy rows or in local dev. */
const DEMO_KEY_MATERIAL = "sambhal-demo-portal-credentials-key";

function productionLike() {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.COMMUNICATIONS_PROVIDER_MODE === "live"
  );
}

function hashKey(secret: string) {
  return createHash("sha256").update(secret).digest();
}

/**
 * Where the credentials encryption key comes from.
 * "demo_fallback" means stored secrets are protected only by a string in the public repo.
 */
export function credentialsKeySource(): "PORTAL_CREDENTIALS_KEY" | "N8N_WEBHOOK_SECRET" | "demo_fallback" {
  if (process.env.PORTAL_CREDENTIALS_KEY?.trim()) return "PORTAL_CREDENTIALS_KEY";
  if (process.env.N8N_WEBHOOK_SECRET?.trim()) return "N8N_WEBHOOK_SECRET";
  return "demo_fallback";
}

export class CredentialsKeyNotConfiguredError extends Error {
  constructor() {
    super(
      "credentials_key_not_configured: set PORTAL_CREDENTIALS_KEY before saving secrets in production",
    );
    this.name = "CredentialsKeyNotConfiguredError";
  }
}

/** Key used for new ciphertext. Refuses the public demo key on production-like hosts. */
function encryptionKey() {
  const secret =
    process.env.PORTAL_CREDENTIALS_KEY?.trim() || process.env.N8N_WEBHOOK_SECRET?.trim() || null;
  if (secret) return hashKey(secret);
  if (productionLike()) throw new CredentialsKeyNotConfiguredError();
  return hashKey(DEMO_KEY_MATERIAL);
}

/**
 * Keys tried for decryption, newest first. Legacy keys stay readable so that setting
 * PORTAL_CREDENTIALS_KEY later does not orphan rows written under an older key; the
 * next save re-encrypts them with the current key.
 */
function decryptionKeys() {
  const candidates = [
    process.env.PORTAL_CREDENTIALS_KEY?.trim(),
    process.env.N8N_WEBHOOK_SECRET?.trim(),
    DEMO_KEY_MATERIAL,
  ].filter((v): v is string => Boolean(v));
  return [...new Set(candidates)].map(hashKey);
}

/** Encrypt portal credentials for server-side storage. Never send ciphertext to the browser as usable secrets. */
export function encryptPortalCredentials(data: Record<string, string>): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(data), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptPortalCredentials(
  payload: string | null | undefined,
): Record<string, string> | null {
  if (!payload?.startsWith("v1:")) return null;
  const [, ivB64, tagB64, dataB64] = payload.split(":");
  if (!ivB64 || !tagB64 || !dataB64) return null;
  for (const key of decryptionKeys()) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
      decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataB64, "base64url")),
        decipher.final(),
      ]);
      return JSON.parse(decrypted.toString("utf8")) as Record<string, string>;
    } catch {
      /* wrong key (GCM auth fails) — try the next candidate */
    }
  }
  return null;
}

export function credentialsHint(data: Record<string, string>): string {
  const label = data.account_label || data.email || data.client_id || data.username || "configured";
  return String(label).slice(0, 64);
}
