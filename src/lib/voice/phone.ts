import { createHash } from "node:crypto";

/** Normalize Indian and E.164-ish mobile numbers for dial + dedupe. */
export function normalizeVoicePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = String(raw).replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function maskPhone(phone: string | null | undefined, canViewFull: boolean): string {
  if (!phone) return "—";
  if (canViewFull) return phone.startsWith("+") ? phone : `+${phone}`;
  const d = phone.replace(/\D/g, "");
  if (d.length < 4) return "****";
  return `******${d.slice(-4)}`;
}

export function isValidDialablePhone(phone: string | null | undefined): boolean {
  return Boolean(normalizeVoicePhone(phone));
}

/** One-way fingerprint for audit/frequency without logging full MSISDN. */
export function phoneFingerprint(phoneNormalized: string): string {
  return createHash("sha256").update(`voice:${phoneNormalized}`).digest("hex").slice(0, 32);
}
