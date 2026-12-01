/**
 * Create or reset the isolated Demo Realty pilot tenant.
 *
 *   npx tsx scripts/demo-pilot-setup.ts
 *   npx tsx scripts/demo-pilot-setup.ts --reset
 *
 * Safe: only mutates slug=demo-realty when is_demo=true.
 */
import { ensurePilotTenant, PILOT_EMAIL, PILOT_PASSWORD, PILOT_SLUG } from "../src/lib/demo/pilot-tenant";

async function main() {
  const reset = process.argv.includes("--reset");
  const result = await ensurePilotTenant({ reset });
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
        email: PILOT_EMAIL,
        password: PILOT_PASSWORD,
        microsite_path: `/site/${PILOT_SLUG}`,
        counts: result.counts,
        note: "Fictional demo data only. Do not use for production dealers.",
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
