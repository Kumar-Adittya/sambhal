/**
 * Staging recipient guards.
 * - Local/mock: allowlists optional (unset = open) so PGlite/dev stays usable.
 * - Production-like / live: allowlists required by default (fail closed when empty).
 *   Set COMM_REQUIRE_STAGING_ALLOWLIST=0 for true production customer sends.
 */

import { isCommunicationsProductionHost } from "@/lib/communications/env";

function splitList(raw: string | undefined) {
  return (raw || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function stagingAllowlistsConfigured() {
  return Boolean(
    process.env.COMM_STAGING_ALLOWLIST_EMAILS?.trim() ||
      process.env.COMM_STAGING_ALLOWLIST_PHONES?.trim(),
  );
}

/** Whether empty allowlists must block sends (fail closed). */
export function stagingAllowlistRequired() {
  const raw = process.env.COMM_REQUIRE_STAGING_ALLOWLIST?.trim().toLowerCase();
  if (raw === "0" || raw === "false" || raw === "off" || raw === "no") return false;
  if (raw === "1" || raw === "true" || raw === "on" || raw === "yes") return true;
  return isCommunicationsProductionHost();
}

export function stagingMaxBatch(defaultBatch = 20) {
  const n = Number(process.env.COMM_STAGING_MAX_BATCH || defaultBatch);
  if (!Number.isFinite(n) || n < 1) return defaultBatch;
  return Math.min(50, Math.floor(n));
}

/**
 * Returns null if allowed; otherwise a skip reason.
 * Never logs full recipient addresses.
 */
export function stagingRecipientBlocked(input: {
  channel: string;
  phone?: string | null;
  email?: string | null;
}): string | null {
  if (!stagingAllowlistsConfigured()) {
    if (stagingAllowlistRequired()) return "staging_allowlist_required";
    return null;
  }
  const emails = splitList(process.env.COMM_STAGING_ALLOWLIST_EMAILS);
  const phones = splitList(process.env.COMM_STAGING_ALLOWLIST_PHONES).map((p) =>
    p.replace(/\D/g, ""),
  );

  if (input.channel === "email") {
    const email = (input.email || "").trim().toLowerCase();
    if (!email) return "staging_missing_email";
    if (!emails.includes(email)) return "staging_email_not_allowlisted";
    return null;
  }

  const phone = (input.phone || "").replace(/\D/g, "");
  if (!phone) return "staging_missing_phone";
  if (!phones.some((p) => phone.endsWith(p) || p.endsWith(phone))) {
    return "staging_phone_not_allowlisted";
  }
  return null;
}
