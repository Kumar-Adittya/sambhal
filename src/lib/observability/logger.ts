/**
 * Structured JSON logging for server-side use.
 * Never log passwords, tokens, payment secrets, or full PII payloads.
 */

import { randomUUID } from "node:crypto";

export type LogLevel = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEYS =
  /^(password|passwd|secret|token|authorization|cookie|api[_-]?key|access[_-]?token|refresh[_-]?token|razorpay|webhook[_-]?secret|credentials|card|cvv|otp)$/i;

function scrub(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (value == null) return value;
  if (typeof value === "string") {
    if (value.length > 500) return `${value.slice(0, 120)}…[truncated]`;
    return value;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => scrub(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.test(k)) {
      out[k] = "[redacted]";
      continue;
    }
    // Avoid dumping customer mobile/email at depth 0 in free-form bodies
    if (depth === 0 && /^(mobile|phone|email|whatsapp)/i.test(k) && typeof v === "string") {
      out[k] = maskPii(v);
      continue;
    }
    out[k] = scrub(v, depth + 1);
  }
  return out;
}

export function maskPii(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 10) return `***${digits.slice(-4)}`;
  if (value.includes("@")) {
    const [u, d] = value.split("@");
    return `${(u || "?").slice(0, 1)}***@${d || "?"}`;
  }
  if (value.length <= 4) return "***";
  return `${value.slice(0, 2)}***`;
}

export function newRequestId(existing?: string | null) {
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
  return randomUUID();
}

export function log(level: LogLevel, message: string, fields?: Record<string, unknown>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...(fields ? (scrub(fields) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export function logInfo(message: string, fields?: Record<string, unknown>) {
  log("info", message, fields);
}

export function logWarn(message: string, fields?: Record<string, unknown>) {
  log("warn", message, fields);
}

export function logError(message: string, fields?: Record<string, unknown>) {
  log("error", message, fields);
}

/** Safe public API error — never leak stacks. */
export function publicError(message: string, status = 500, requestId?: string) {
  return Response.json(
    {
      error: message,
      ...(requestId ? { request_id: requestId } : {}),
    },
    { status },
  );
}
