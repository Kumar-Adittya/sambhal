/**
 * Sanitize operator-facing WhatsApp diagnostics — never echo tokens/secrets.
 */

const SECRETISH =
  /(access[_\s-]?token|app[_\s-]?secret|bearer\s+[a-z0-9._-]+|EAA[A-Za-z0-9]+|sk-[A-Za-z0-9]+)/gi;

export function sanitizeWaDiagnostic(input: string | null | undefined, maxLen = 280): string | null {
  if (!input?.trim()) return null;
  let out = input.trim().replace(SECRETISH, "[redacted]");
  // Strip long hex/base64-looking blobs
  out = out.replace(/[A-Za-z0-9_/+-]{40,}/g, "[redacted-blob]");
  if (out.length > maxLen) out = `${out.slice(0, maxLen - 1)}…`;
  return out;
}

/** Sanitize Meta Graph message ids for evidence packs (keep prefix + short suffix). */
export function sanitizeMetaMessageId(id: string | null | undefined): string | null {
  if (!id?.trim()) return null;
  const v = id.trim();
  if (v.length <= 12) return `${v.slice(0, 4)}…`;
  return `${v.slice(0, 8)}…${v.slice(-4)}`;
}

/** Mask E.164 / display phone numbers for evidence (keep country + last 2). */
export function sanitizePhoneNumber(input: string | null | undefined): string | null {
  if (!input?.trim()) return null;
  const digits = input.replace(/\D/g, "");
  if (digits.length < 4) return "[redacted-phone]";
  return `${digits.slice(0, Math.min(3, digits.length - 2))}***${digits.slice(-2)}`;
}

const SENSITIVE_DETAIL_KEYS = new Set([
  "access_token",
  "app_secret",
  "authorization",
  "bearer",
  "password",
  "webhook_verify_token",
  "verify_token",
  "raw",
  "raw_body",
  "payload",
  "headers",
]);

/** Deep-sanitize evidence detail objects (no credentials / full phones / raw payloads). */
export function sanitizeEvidenceDetail(
  input: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!input) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const lk = key.toLowerCase();
    if (SENSITIVE_DETAIL_KEYS.has(lk) || lk.includes("secret") || lk.includes("token")) {
      out[key] = "[redacted]";
      continue;
    }
    if (lk.includes("phone") || lk === "from" || lk === "to" || lk === "wa_id" || lk === "recipient_id") {
      out[key] = typeof value === "string" ? sanitizePhoneNumber(value) : "[redacted-phone]";
      continue;
    }
    if (lk.includes("message_id") || lk === "provider_message_id" || lk === "id") {
      out[key] = typeof value === "string" ? sanitizeMetaMessageId(value) : value;
      continue;
    }
    if (typeof value === "string") {
      out[key] = sanitizeWaDiagnostic(value, 200);
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      out[key] = sanitizeEvidenceDetail(value as Record<string, unknown>);
      continue;
    }
    if (Array.isArray(value)) {
      out[key] = value.slice(0, 20).map((v) =>
        typeof v === "string"
          ? sanitizeWaDiagnostic(v, 120)
          : v && typeof v === "object"
            ? sanitizeEvidenceDetail(v as Record<string, unknown>)
            : v,
      );
      continue;
    }
    out[key] = value;
  }
  return out;
}
