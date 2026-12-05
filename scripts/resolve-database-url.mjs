/**
 * Pick a usable Postgres URL for migrate / runtime.
 *
 * Vercel Prisma Postgres may inject DATABASENEW_* while a broken manual
 * DATABASE_URL (e.g. host=base) still shadows the build. Prefer known-good
 * integration URLs and skip placeholder hosts / prisma:// protocols for node-pg.
 */
import { parse } from "pg-connection-string";

const PLACEHOLDER_HOSTS = new Set(["", "base", "host", "hostname", "example.com"]);

function isPlaceholderHost(host) {
  if (!host) return true;
  const h = String(host).toLowerCase().trim();
  return PLACEHOLDER_HOSTS.has(h);
}

function isPrismaProtocol(url) {
  const u = url.trim().toLowerCase();
  return u.startsWith("prisma://") || u.startsWith("prisma+postgres://");
}

/** @param {string} url */
export function isUsablePgUrl(url) {
  if (!url?.trim()) return false;
  if (isPrismaProtocol(url)) return false;
  try {
    const parsed = parse(url);
    if (isPlaceholderHost(parsed.host)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * @returns {{ url: string, unpooled: string, source: string }}
 */
export function resolveDatabaseUrls() {
  const candidates = [
    ["DATABASENEW_POSTGRES_URL", process.env.DATABASENEW_POSTGRES_URL],
    ["DATABASENEW_DATABASE_URL_POOLED", process.env.DATABASENEW_DATABASE_URL_POOLED],
    ["DATABASENEW_DATABASE_URL", process.env.DATABASENEW_DATABASE_URL],
    ["POSTGRES_URL", process.env.POSTGRES_URL],
    ["DATABASE_URL_UNPOOLED", process.env.DATABASE_URL_UNPOOLED],
    ["DATABASE_URL", process.env.DATABASE_URL],
  ];

  /** @type {{ key: string, value: string }[]} */
  const usable = [];
  for (const [key, value] of candidates) {
    if (value?.trim() && isUsablePgUrl(value)) {
      usable.push({ key, value: value.trim() });
    }
  }

  if (usable.length === 0) {
    const fallback = process.env.DATABASE_URL?.trim() || "";
    return { url: fallback, unpooled: fallback, source: fallback ? "DATABASE_URL(raw)" : "(none)" };
  }

  const preferredUnpooled =
    usable.find((c) => c.key.includes("UNPOOLED") || c.key.includes("POSTGRES_URL")) ||
    usable[0];
  const preferredPooled =
    usable.find((c) => c.key.includes("POOLED")) || usable[0];

  return {
    url: preferredPooled.value,
    unpooled: preferredUnpooled.value,
    source: `${preferredPooled.key}+${preferredUnpooled.key}`,
  };
}
