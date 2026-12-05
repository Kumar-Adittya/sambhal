/**
 * Prefer Vercel Prisma Postgres DATABASENEW_* URLs over a broken manual DATABASE_URL.
 */

const PLACEHOLDER_HOSTS = new Set(["", "base", "host", "hostname", "example.com"]);

function hostnameOf(connectionString: string): string {
  try {
    return new URL(connectionString.replace(/^postgresql:/i, "http:")).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isUsablePgUrl(url: string | undefined | null): boolean {
  if (!url?.trim()) return false;
  const u = url.trim().toLowerCase();
  if (u.startsWith("prisma://") || u.startsWith("prisma+postgres://")) return false;
  const host = hostnameOf(url);
  return !PLACEHOLDER_HOSTS.has(host);
}

/** Runtime Postgres URL for the app pool (skips placeholder DATABASE_URL). */
export function resolveRuntimeDatabaseUrl(): string {
  const candidates = [
    process.env.DATABASENEW_POSTGRES_URL,
    process.env.DATABASENEW_DATABASE_URL_POOLED,
    process.env.DATABASENEW_DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL_UNPOOLED,
    process.env.DATABASE_URL,
  ];
  for (const c of candidates) {
    if (isUsablePgUrl(c)) return c!.trim();
  }
  return process.env.DATABASE_URL?.trim() ?? "";
}
