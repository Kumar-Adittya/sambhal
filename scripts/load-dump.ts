/**
 * Apply empty-DB bootstrap dump (admin + pilot) against DATABASE_URL / DATABASENEW_*.
 *
 *   npm run migrate && npm run dump:load
 */
import { resolveDatabaseUrls } from "./resolve-database-url.mjs";

async function main() {
  const resolved = resolveDatabaseUrls();
  if (!resolved.url) {
    console.error("dump:load: no DATABASE_URL / DATABASENEW_* configured");
    process.exit(1);
  }
  console.log(`dump:load: using ${resolved.source}`);

  // Ensure app pool sees the same URL (resolve-database-url prefers DATABASENEW_*).
  if (!process.env.DATABASE_URL?.trim()) {
    process.env.DATABASE_URL = resolved.url;
  }

  const { ensureSeeded, sqlOne } = await import("../src/lib/db");
  const { loadEmptyDbDump, shouldLoadEmptyDbDump, BOOTSTRAP_ADMIN_EMAIL } = await import(
    "../dump/seed"
  );
  const { PILOT_SLUG, resolvePilotEmail } = await import("../src/lib/demo/pilot-credentials");

  // Warm schema / pool; ensureSeeded itself loads dump when empty.
  await ensureSeeded();

  if (await shouldLoadEmptyDbDump()) {
    const result = await loadEmptyDbDump({ force: true });
    if (!result.ok) {
      console.error("dump:load failed", result);
      process.exit(1);
    }
  } else {
    const admin = await sqlOne(`select id from portal_users where lower(email)=lower($1)`, [
      BOOTSTRAP_ADMIN_EMAIL,
    ]);
    const pilot = await sqlOne(`select id from accounts where slug=$1`, [PILOT_SLUG]);
    console.log(
      `dump:load: skipped (accounts exist). admin=${admin ? "yes" : "no"} pilot=${pilot ? "yes" : "no"}`,
    );
  }

  const pilotEmail = resolvePilotEmail() || "(set BOOTSTRAP_PILOT_EMAIL)";
  console.log(`dump:load: ready — admin ${BOOTSTRAP_ADMIN_EMAIL} · pilot ${pilotEmail} (${PILOT_SLUG})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
