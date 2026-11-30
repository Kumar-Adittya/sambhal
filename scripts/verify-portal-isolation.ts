import { ensureSeeded, sqlOne } from "../src/lib/db";
import { ensurePortalIntegrations } from "../src/lib/seed";
import { listPortalIntegrations, submitDistribution } from "../src/lib/integrations/portals/service";
import { getListings, getPublicDealer } from "../src/lib/queries";

async function main() {
  console.log("seeding…");
  await ensureSeeded();
  await ensurePortalIntegrations();

  const dealers = ["aura-estates", "nestfind", "sharma-properties"];
  for (const slug of dealers) {
    const acct = await sqlOne<{ id: string }>(`select id from accounts where slug=$1`, [slug]);
    if (!acct) throw new Error(`missing dealer ${slug}`);
    const listings = await getListings(acct.id);
    const portals = await listPortalIntegrations(acct.id);
    const user = await sqlOne(`select email from portal_users where account_id=$1`, [acct.id]);
    const site = await getPublicDealer(slug);
    if (!listings.length) throw new Error(`${slug} has no listings`);
    if (portals.length !== 5) throw new Error(`${slug} portal count ${portals.length}`);
    if (!user) throw new Error(`${slug} missing portal user`);
    if (!site) throw new Error(`${slug} microsite missing`);
    console.log(`OK dealer ${slug}: listings=${listings.length} portals=${portals.length}`);
  }

  const aura = await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`);
  const nest = await sqlOne<{ id: string }>(`select id from accounts where slug='nestfind'`);
  if (!aura || !nest) throw new Error("missing aura/nest accounts");

  const auraListing = await sqlOne<{ id: string }>(
    `select id from listings where account_id=$1 limit 1`,
    [aura.id],
  );
  if (!auraListing) throw new Error("aura listing missing");

  const leaked = await sqlOne(`select id from listings where account_id=$1 and id=$2`, [
    nest.id,
    auraListing.id,
  ]);
  if (leaked) throw new Error("CROSS-TENANT LEAK: Aura listing visible under NestFind");

  const result = await submitDistribution({
    accountId: aura.id,
    listingId: auraListing.id,
    portalCodes: ["99acres", "housing"],
    action: "publish",
  });
  if ("error" in result) throw new Error(String(result.error));
  for (const r of result.results) {
    if (r.status === "published") throw new Error("Demo publish incorrectly marked Published");
    console.log(`OK publish ${r.portal_code}: ${r.status}`);
  }

  const nestPortalRow = await sqlOne(
    `select id from portal_listings where account_id=$1 and listing_id=$2`,
    [nest.id, auraListing.id],
  );
  if (nestPortalRow) throw new Error("CROSS-TENANT LEAK: Aura listing in NestFind portal_listings");

  const auraPortalCount = await sqlOne<{ c: number }>(
    `select count(*)::int as c from portal_listings where account_id=$1`,
    [aura.id],
  );
  console.log(`OK aura portal_listings=${auraPortalCount?.c}`);
  console.log("OK isolation + demo dealers + microsite lookup");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
