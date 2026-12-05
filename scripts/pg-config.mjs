/**
 * Shared Postgres client options for Vercel / Supabase / Neon.
 *
 * Vercel builds often fail when DATABASE_URL points at a managed Postgres
 * host without usable SSL, or when DNS returns IPv6-only addresses that the
 * build sandbox cannot reach (common with Supabase direct hosts).
 */
import dns from "node:dns";
import { parse } from "pg-connection-string";

// Prefer IPv4 so Supabase/Neon direct hosts resolve on Vercel build runners.
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Older Node — ignore.
}

export function isLocalPgHost(host) {
  if (!host) return true;
  const h = host.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h.endsWith(".local");
}

/**
 * @param {string} connectionString
 * @param {{ max?: number }} [poolOpts]
 */
export function pgClientConfig(connectionString, poolOpts = {}) {
  const parsed = parse(connectionString);
  const local = isLocalPgHost(parsed.host);
  /** @type {import("pg").ClientConfig & import("pg").PoolConfig} */
  const config = {
    connectionString,
    connectionTimeoutMillis: 20_000,
    ...poolOpts,
  };
  if (!local) {
    // Managed Postgres (Supabase/Neon/etc.) requires TLS. Use no-verify so
    // sslmode=require URLs do not fail certificate chain checks on serverless.
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

/** @param {unknown} error */
export function isPgConnectionError(error) {
  if (!error || typeof error !== "object") return false;
  const err = /** @type {{ code?: string; message?: string }} */ (error);
  const code = err.code ?? "";
  const message = (err.message ?? "").toLowerCase();
  if (
    [
      "ENOTFOUND",
      "ECONNREFUSED",
      "ECONNRESET",
      "ETIMEDOUT",
      "EAI_AGAIN",
      "ENETUNREACH",
      "EHOSTUNREACH",
      "ERR_SOCKET_CONNECTION_TIMEOUT",
      "28P01", // invalid password
      "28000", // invalid authorization
      "57P03", // cannot_connect_now
    ].includes(code)
  ) {
    return true;
  }
  return (
    message.includes("timeout") ||
    message.includes("ssl") ||
    message.includes("certificate") ||
    message.includes("self-signed") ||
    message.includes("password authentication failed") ||
    message.includes("could not connect") ||
    message.includes("connection terminated") ||
    message.includes("getaddrinfo") ||
    message.includes("no pg_hba.conf") ||
    // Prisma Postgres / managed account restrictions during Vercel builds
    message.includes("planlimitreached") ||
    message.includes("account has restrictions") ||
    message.includes("failed to identify your database")
  );
}

/** Redacted host/db summary for logs — never prints passwords. */
export function describePgTarget(connectionString) {
  try {
    const parsed = parse(connectionString || "");
    const host = parsed.host || "(missing-host)";
    const port = parsed.port || "5432";
    const database = parsed.database || "(missing-db)";
    return `host=${host} port=${port} database=${database}`;
  } catch {
    return "host=(unparseable-url)";
  }
}

/** @param {unknown} error */
export function formatPgErrorHint(error, connectionString) {
  const err = /** @type {{ code?: string; message?: string }} */ (error && typeof error === "object" ? error : {});
  const lines = [
    `migrate: connection/query failed: ${err.message ?? String(error)}`,
    "migrate: check Vercel env DATABASE_URL and DATABASE_URL_UNPOOLED:",
    "  • Use the real Neon/Supabase/Vercel Postgres URI (not a placeholder).",
    "  • Host must be a real DNS name (e.g. *.neon.tech / *.supabase.com) — not localhost, HOST, or base.",
    "  • Prefer the session / direct (unpooled) URI for migrations — not transaction pooler :6543.",
    "  • Include sslmode=require for managed Postgres.",
  ];
  if (err.code) lines.splice(1, 0, `migrate: error code: ${err.code}`);
  if (connectionString) {
    lines.splice(2, 0, `migrate: parsed target: ${describePgTarget(connectionString)}`);
  }
  return lines.join("\n");
}
