const SECRET_KEYS = new Set([
  "api_key",
  "client_secret",
  "secret",
  "password",
  "feed_password",
  "webhook_secret",
  "access_token",
  "refresh_token",
  "token",
]);

/** Mask PII / secrets for structured logs. Never log raw credentials. */
export function maskPii(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === "string") {
    if (value.length <= 4) return "***";
    if (/^\+?\d{8,}$/.test(value.replace(/\s/g, ""))) {
      return `${value.slice(0, 2)}******${value.slice(-2)}`;
    }
    if (value.includes("@")) {
      const [u, d] = value.split("@");
      return `${(u || "*").slice(0, 1)}***@${d || "***"}`;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(maskPii);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEYS.has(k.toLowerCase()) || k.toLowerCase().includes("secret") || k.toLowerCase().includes("password")) {
        out[k] = "[REDACTED]";
      } else if (k.toLowerCase().includes("mobile") || k.toLowerCase().includes("phone")) {
        out[k] = maskPii(String(v ?? ""));
      } else if (k.toLowerCase().includes("email")) {
        out[k] = maskPii(String(v ?? ""));
      } else {
        out[k] = maskPii(v);
      }
    }
    return out;
  }
  return value;
}

export function safeLogMeta(meta: Record<string, unknown>): Record<string, unknown> {
  return maskPii(meta) as Record<string, unknown>;
}
