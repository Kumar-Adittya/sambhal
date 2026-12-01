import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function keyBytes() {
  const secret =
    process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
    process.env.N8N_WEBHOOK_SECRET?.trim() ||
    "sambhal-demo-portal-credentials-key";
  return createHash("sha256").update(secret).digest();
}

/** Encrypt portal credentials for server-side storage. Never send ciphertext to the browser as usable secrets. */
export function encryptPortalCredentials(data: Record<string, string>): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(), iv);
  const plaintext = Buffer.from(JSON.stringify(data), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptPortalCredentials(
  payload: string | null | undefined,
): Record<string, string> | null {
  if (!payload?.startsWith("v1:")) return null;
  try {
    const [, ivB64, tagB64, dataB64] = payload.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = createDecipheriv("aes-256-gcm", keyBytes(), Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString("utf8")) as Record<string, string>;
    return parsed;
  } catch {
    return null;
  }
}

export function credentialsHint(data: Record<string, string>): string {
  const label = data.account_label || data.email || data.client_id || data.username || "configured";
  return String(label).slice(0, 64);
}
