/**
 * Pilot dealer identity — email/password from env only (never commit real secrets).
 *
 *   BOOTSTRAP_PILOT_EMAIL or PILOT_EMAIL
 *   BOOTSTRAP_PILOT_PASSWORD or PILOT_PASSWORD
 */

export const PILOT_SLUG = "demo-realty";
export const PILOT_OWNER = "Priya Demo";
export const PILOT_BUSINESS = "Demo Realty";
export const PILOT_MARK = "[FICTIONAL DEMO DATA]";

function envFirst(...names: string[]) {
  for (const name of names) {
    const v = process.env[name]?.trim();
    if (v) return v;
  }
  return "";
}

/** Pilot login email from env. Empty if unset. */
export function resolvePilotEmail() {
  return envFirst("BOOTSTRAP_PILOT_EMAIL", "PILOT_EMAIL");
}

/** Pilot login password from env. Empty if unset — never falls back to a codebase default. */
export function resolvePilotPassword() {
  return envFirst("BOOTSTRAP_PILOT_PASSWORD", "PILOT_PASSWORD");
}

export function getPilotCredentialsOrThrow(context: string) {
  const email = resolvePilotEmail();
  const password = resolvePilotPassword();
  if (!email || !password) {
    throw new Error(
      `${context}: set BOOTSTRAP_PILOT_EMAIL (or PILOT_EMAIL) and BOOTSTRAP_PILOT_PASSWORD (or PILOT_PASSWORD). No hardcoded pilot credentials.`,
    );
  }
  if (password.length < 8) {
    throw new Error(`${context}: pilot password must be at least 8 characters`);
  }
  return { email, password, slug: PILOT_SLUG };
}

/** @deprecated Prefer resolvePilotEmail() — kept as lazy getter for older imports. */
export function getPilotEmail() {
  return resolvePilotEmail();
}

/** @deprecated Prefer resolvePilotPassword(). */
export function getPilotPassword() {
  return resolvePilotPassword();
}
