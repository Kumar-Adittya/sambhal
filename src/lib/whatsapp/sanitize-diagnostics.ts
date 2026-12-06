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
