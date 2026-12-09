/**
 * Create (or rebuild) the Aravali Crest Realty walkthrough agency.
 *
 * Local dev (npm run dev, PGlite) creates it automatically on startup; this
 * script is for a real Postgres database.
 *
 *   DATABASE_URL=postgresql://localhost/... npm run seed:walkthrough
 *   ... npm run seed:walkthrough -- --reset      # rebuild with fresh dates
 *
 * Remote databases need two extra guards, so it can't hit a shared DB by accident:
 *   SEED_TARGET_HOST=<host from DATABASE_URL>  WALKTHROUGH_PASSWORD=<login password>
 *
 * Only the account with slug "aravali-crest" and owner ankit@aravalicrest.in
 * is ever deleted or rebuilt. Nothing is sent: WhatsApp stays disconnected and
 * customer-facing automations are off.
 */
import {
  ensureWalkthroughTenant,
  walkthroughCounts,
  WT_LOCAL_PASSWORD,
  WT_OWNER_EMAIL,
  WT_SLUG,
} from "../src/lib/demo/walkthrough-tenant";

function host(url: string) {
  try {
    return new URL(url.replace(/^postgres(ql)?:/i, "http:")).hostname;
  } catch {
    return "";
  }
}

async function main() {
  const url = process.env.DATABASE_URL?.trim() || "";
  if (!url) {
    console.error("DATABASE_URL is not set. For local PGlite just run `npm run dev`; the account is created on startup.");
    process.exit(1);
  }
  const h = host(url);
  const local = ["localhost", "127.0.0.1", "::1"].includes(h);
  let password = process.env.WALKTHROUGH_PASSWORD?.trim() || "";
  if (!local) {
    if (process.env.SEED_TARGET_HOST?.trim() !== h) {
      console.error(`Remote database (${h}). Set SEED_TARGET_HOST=${h} to confirm.`);
      process.exit(1);
    }
    if (!password) {
      console.error("Remote database: set WALKTHROUGH_PASSWORD for the team logins.");
      process.exit(1);
    }
  }
  password ||= WT_LOCAL_PASSWORD;

  const result = await ensureWalkthroughTenant({ reset: process.argv.includes("--reset"), password });
  if (!result.ok) {
    console.error(result.error);
    process.exit(1);
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        created: result.created,
        slug: WT_SLUG,
        login: WT_OWNER_EMAIL,
        microsite: `/site/${WT_SLUG}`,
        counts: await walkthroughCounts(result.accountId),
        note: result.created ? undefined : "Already exists. Pass --reset to rebuild with fresh dates.",
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
