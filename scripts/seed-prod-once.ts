/**
 * One-shot production bootstrap against Prisma Postgres:
 * - migrations are assumed applied (npm run migrate)
 * - demo dealers already present from ensureSeeded / seedDemoData
 * - fills Demo Realty pilot inventory without createBrand→ensureSeeded deadlock
 *
 *   ALLOW_DEMO_SEED=1 npx tsx scripts/seed-prod-once.ts
 */
import pg from "pg";
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { resolveDatabaseUrls } from "./resolve-database-url.mjs";
import { pgClientConfig } from "./pg-config.mjs";

import {
  getPilotCredentialsOrThrow,
  PILOT_MARK,
  PILOT_SLUG,
} from "../src/lib/demo/pilot-credentials";

const { email: PILOT_EMAIL, password: PILOT_PASSWORD } = getPilotCredentialsOrThrow(
  "seed-prod-once",
);
const IMG = [
  "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=80",
  "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80",
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=80",
];

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

async function main() {
  const resolved = resolveDatabaseUrls();
  if (!resolved.unpooled) {
    console.error("no database url");
    process.exit(1);
  }
  console.log(`seed-prod-once: connecting via ${resolved.source}`);
  const client = new pg.Client(pgClientConfig(resolved.unpooled));
  await client.connect();
  await client.query("set statement_timeout = '120s'");

  try {
    const mig = await client.query<{ c: number }>(
      "select count(*)::int as c from schema_migrations",
    );
    console.log(`seed-prod-once: migrations applied=${mig.rows[0]?.c ?? 0}`);

    const accounts = await client.query<{ slug: string; c: number }>(
      `select a.slug, count(l.id)::int as c
       from accounts a
       left join listings l on l.account_id=a.id
       group by a.slug order by a.slug`,
    );
    console.log("seed-prod-once: dealers", accounts.rows);

    const pilot = await client.query<{ id: string }>(
      `select id from accounts where slug=$1 and is_demo=true`,
      [PILOT_SLUG],
    );
    let accountId = pilot.rows[0]?.id;

    if (accountId) {
      const listingCount = await client.query<{ c: number }>(
        `select count(*)::int as c from listings where account_id=$1`,
        [accountId],
      );
      if ((listingCount.rows[0]?.c ?? 0) > 0) {
        console.log("seed-prod-once: pilot already has inventory — done");
        return;
      }
      console.log("seed-prod-once: resetting empty pilot shell");
      await client.query(`delete from accounts where id=$1 and is_demo=true and slug=$2`, [
        accountId,
        PILOT_SLUG,
      ]);
      accountId = undefined;
    }

    console.log("seed-prod-once: creating pilot account");
    const created = await client.query<{ id: string }>(
      `insert into accounts
        (slug, product_name, status, owner_email, billing_email, is_demo,
         subscription_plan, subscription_status)
       values ($1,'Sambhal Property','active',$2,$2,true,'growth','active')
       returning id`,
      [PILOT_SLUG, PILOT_EMAIL],
    );
    accountId = created.rows[0].id;

    await client.query(
      `insert into dealer_profiles
        (account_id, business_name, owner_name, mobile, whatsapp_number, email,
         city, state, description, onboarding_step, onboarding_completed)
       values ($1,'Demo Realty','Priya Demo','910000040001','910000040001',$2,
               'Bengaluru','Karnataka',$3,6,true)`,
      [
        accountId,
        PILOT_EMAIL,
        `${PILOT_MARK} Pilot dealer for property-dealer demonstrations.`,
      ],
    );
    await client.query(
      `insert into account_config (account_id, business_type) values ($1,'agency')
       on conflict (account_id) do nothing`,
      [accountId],
    );
    await client.query(
      `insert into account_wa (account_id, connection_status, mode, phone_number_id, display_number)
       values ($1,'disconnected','demo','demo-pilot-wa','910000040001')
       on conflict (account_id) do update set mode='demo', updated_at=now()`,
      [accountId],
    );
    await client.query(
      `insert into microsite_settings
        (account_id, template_id, primary_color, accent_color, hero_title, hero_subtitle,
         about_text, contact_phone, contact_email, contact_whatsapp, published, seo_title, seo_description)
       values ($1,'professional','#0F3D2E','#C4A35A',$2,$3,$4,'910000040001',$5,'910000040001',true,$6,$7)
       on conflict (account_id) do update set published=true, updated_at=now()`,
      [
        accountId,
        "Demo Realty — homes worth visiting",
        `${PILOT_MARK} Curated sample inventory for dealer walkthroughs.`,
        `${PILOT_MARK} Demo Realty is a fictional agency used only for Sambhal product demonstrations.`,
        PILOT_EMAIL,
        "Demo Realty | Sample Properties",
        `${PILOT_MARK} Fictional microsite for pilot demos.`,
      ],
    );
    await client.query(
      `insert into usage_caps (account_id) values ($1) on conflict (account_id) do nothing`,
      [accountId],
    );

    const user = await client.query<{ id: string }>(
      `insert into portal_users (email, name, password_hash, role, account_id, active)
       values ($1,'Priya Demo',$2,'dealer_admin',$3,true)
       on conflict (email) do update set account_id=excluded.account_id, active=true
       returning id`,
      [PILOT_EMAIL, hashPassword(PILOT_PASSWORD), accountId],
    );
    if (user.rows[0]?.id) {
      await client.query(`update accounts set owner_user_id=$2 where id=$1`, [
        accountId,
        user.rows[0].id,
      ]);
    }

    const plan = await client.query<{ id: string }>(
      `select id from subscription_plans where code='growth' limit 1`,
    );
    if (plan.rows[0]?.id) {
      const start = new Date();
      const end = new Date(start);
      end.setFullYear(end.getFullYear() + 1);
      await client.query(
        `insert into subscriptions
          (account_id, plan_id, status, billing_cycle, current_period_start, current_period_end, demo)
         values ($1,$2,'active','yearly',$3,$4,true)
         on conflict do nothing`,
        [accountId, plan.rows[0].id, start.toISOString(), end.toISOString()],
      );
    }

    const brand = await client.query<{ id: string }>(
      `insert into brands (
         account_id, name, slug, primary_color, accent_color,
         contact_phone, contact_email, contact_whatsapp, description, is_default
       ) values ($1,'Demo Realty Properties',$2,'#0F3D2E','#C4A35A',
                 '910000040001',$3,'910000040001',$4,true)
       returning id`,
      [
        accountId,
        slugify("demo-realty-properties"),
        PILOT_EMAIL,
        `${PILOT_MARK} Sample multi-project brand for dealer demos.`,
      ],
    );
    const brandId = brand.rows[0].id;

    const projects = [
      { name: "Green Valley Residency", locality: "Whitefield", min: 6500000, max: 12500000 },
      { name: "Urban Heights", locality: "Indiranagar", min: 9500000, max: 22000000 },
      { name: "Premium Villas", locality: "Sarjapur", min: 18000000, max: 45000000 },
    ] as const;
    const projectIds: string[] = [];
    for (const p of projects) {
      const row = await client.query<{ id: string }>(
        `insert into projects (
           account_id, brand_id, name, slug, project_type, city, locality, state, pincode,
           address, price_min, price_max, amenities, gallery, description,
           location_highlights, published
         ) values (
           $1,$2,$3,$4,'residential','Bengaluru',$5,'Karnataka','560066',
           $6,$7,$8,$9::text[],$10::text[],$11,$12,true
         ) returning id`,
        [
          accountId,
          brandId,
          p.name,
          slugify(p.name),
          p.locality,
          `${p.locality}, Bengaluru ${PILOT_MARK}`,
          p.min,
          p.max,
          ["Clubhouse", "Parking", "Security"],
          [IMG[0], IMG[1]],
          `${PILOT_MARK} Sample project for demonstration only.`,
          `${PILOT_MARK} Near schools and IT parks (fictional).`,
        ],
      );
      projectIds.push(row.rows[0].id);
    }

    console.log("seed-prod-once: inserting 25 listings + leads");
    for (let i = 0; i < 25; i++) {
      const projectId = projectIds[i % projectIds.length];
      const project = projects[i % projects.length];
      const bhk = (i % 4) + 1;
      const listingType = i % 7 === 0 ? "rent" : "buy";
      const price =
        listingType === "rent" ? 25000 + i * 1500 : project.min + i * 250000;
      await client.query(
        `insert into listings (
           account_id, brand_id, project_id, property_code, title, property_type, listing_type,
           category, city, locality, address, price, negotiable, bhk, bathrooms, area, area_unit,
           furnishing, floor_no, total_floors, amenities, description, images, availability,
           featured, active, source
         ) values (
           $1,$2,$3,$4,$5,'Apartment',$6,'residential','Bengaluru',$7,$8,$9,true,$10,$11,$12,'sqft',
           $13,$14,18,$15::text[],$16,$17::text[],'ready_to_move',$18,true,'manual'
         )`,
        [
          accountId,
          brandId,
          projectId,
          `DR-${String(100 + i).padStart(3, "0")}`,
          `${bhk}BHK ${project.name} · Unit ${i + 1} ${PILOT_MARK}`,
          listingType,
          project.locality,
          `${project.locality}, Bengaluru`,
          price,
          bhk,
          Math.max(1, bhk - 1),
          650 + bhk * 200,
          i % 2 === 0 ? "Semi-furnished" : "Furnished",
          String((i % 12) + 1),
          ["Parking", "Lift", "Security"],
          `${PILOT_MARK} Sample inventory unit. Not a real listing.`,
          [IMG[i % IMG.length], IMG[(i + 1) % IMG.length]],
          i < 5,
        ],
      );
    }

    const leadNames = [
      "Aarav Sample",
      "Diya Example",
      "Kabir Fiction",
      "Ananya Demo",
      "Vivaan Test",
      "Ira Placeholder",
      "Reyansh Mock",
      "Sara Staging",
    ];
    for (let i = 0; i < leadNames.length; i++) {
      await client.query(
        `insert into leads (
           account_id, brand_id, name, mobile, whatsapp_number, email, intent, message,
           source, source_channel, status, priority, consent, whatsapp_consent
         ) values (
           $1,$2,$3,$4,$4,$5,'buy',$6,'website','website',$7,'medium',true,true
         )`,
        [
          accountId,
          brandId,
          leadNames[i],
          `910000041${String(i).padStart(3, "0")}`,
          `lead${i}@example.invalid`,
          `${PILOT_MARK} Sample enquiry about ${projects[i % projects.length].name}.`,
          i % 3 === 0 ? "new" : i % 3 === 1 ? "contacted" : "follow_up_required",
        ],
      );
    }

    const totals = await client.query(
      `select
         (select count(*)::int from accounts) as accounts,
         (select count(*)::int from listings) as listings,
         (select count(*)::int from leads) as leads,
         (select count(*)::int from listings where account_id=$1) as pilot_listings,
         (select count(*)::int from leads where account_id=$1) as pilot_leads`,
      [accountId],
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          slug: PILOT_SLUG,
          email: PILOT_EMAIL,
          microsite: `/site/${PILOT_SLUG}`,
          note: "password from env (not printed)",
          fingerprint: createHash("sha256").update(accountId).digest("hex").slice(0, 12),
          totals: totals.rows[0],
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
