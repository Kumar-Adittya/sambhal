/**
 * Optional staging guards. Enabled only when allowlist env vars are set.
 * Never logs full recipient addresses.
 */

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

export function stagingMaxBatch(defaultBatch = 20) {
  const n = Number(process.env.COMM_STAGING_MAX_BATCH || defaultBatch);
  if (!Number.isFinite(n) || n < 1) return defaultBatch;
  return Math.min(50, Math.floor(n));
}

/** Returns null if allowed or allowlists unset; otherwise a skip reason. */
export function stagingRecipientBlocked(input: {
  channel: string;
  phone?: string | null;
  email?: string | null;
}): string | null {
  if (!stagingAllowlistsConfigured()) return null;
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
