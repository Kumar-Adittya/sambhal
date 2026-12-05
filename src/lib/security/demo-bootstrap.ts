/**
 * Gates demo/pilot seeding so production-like hosts never auto-create
 * fictional dealers or published demo passwords.
 *
 * Local/dev/PGlite: allowed by default.
 * Production / Vercel production|preview / live provider mode: blocked unless
 * ALLOW_DEMO_SEED=1 (explicit operator opt-in).
 */

export function isProductionLikeHost() {
  const vercel = process.env.VERCEL_ENV?.trim().toLowerCase();
  const mode = process.env.COMMUNICATIONS_PROVIDER_MODE?.trim().toLowerCase();
  return (
    process.env.NODE_ENV === "production" ||
    vercel === "production" ||
    vercel === "preview" ||
    mode === "live"
  );
}

export function isDemoBootstrapAllowed() {
  const raw = process.env.ALLOW_DEMO_SEED?.trim().toLowerCase();
  if (raw === "1" || raw === "true" || raw === "yes" || raw === "on") return true;
  if (raw === "0" || raw === "false" || raw === "no" || raw === "off") return false;
  return !isProductionLikeHost();
}
