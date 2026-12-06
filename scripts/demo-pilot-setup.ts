/**
 * Create or reset the isolated Demo Realty pilot tenant.
 *
 *   BOOTSTRAP_PILOT_EMAIL=… BOOTSTRAP_PILOT_PASSWORD=… npx tsx scripts/demo-pilot-setup.ts
 *   … npx tsx scripts/demo-pilot-setup.ts --reset
 *
 * Safe: only mutates slug=demo-realty when is_demo=true.
 */
import {
  ensurePilotTenant,
  getPilotCredentialsOrThrow,
  PILOT_SLUG,
} from "../src/lib/demo/pilot-tenant";

async function main() {
  const creds = getPilotCredentialsOrThrow("demo-pilot-setup");
  const reset = process.argv.includes("--reset");
  const result = await ensurePilotTenant({
    reset,
    email: creds.email,
    password: creds.password,
  });
  if (!result.ok) {
    console.error(JSON.stringify(result, null, 2));
    process.exit(1);
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        created: result.created,
        account_id: result.account.id,
        slug: PILOT_SLUG,
        email: creds.email,
        microsite_path: `/site/${PILOT_SLUG}`,
        counts: result.counts,
        note: "Password taken from env (not printed). Fictional demo data only.",
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
