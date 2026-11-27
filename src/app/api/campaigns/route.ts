import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import { getCampaigns } from "@/lib/queries";
import { slugify } from "@/lib/utils";

export async function GET() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const campaigns = await getCampaigns(account.id);
  return NextResponse.json({ campaigns });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const campaign_key =
    String(body.campaign_key || "").trim() ||
    slugify(name) ||
    `campaign_${Date.now()}`;

  const campaign = await sqlOne(
    `insert into marketing_campaigns (
      account_id, name, source, medium, campaign_key, listing_id, landing_path, spend_inr
    ) values ($1,$2,$3,$4,$5,$6,$7,$8)
    returning *`,
    [
      account.id,
      name,
      String(body.source || "other"),
      body.medium ?? null,
      campaign_key,
      body.listing_id ?? null,
      body.landing_path ?? `/site/${account.slug}`,
      Number(body.spend_inr || 0),
    ],
  );

  revalidatePath("/portal/campaigns");
  return NextResponse.json({ campaign }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const campaign = await sqlOne(
    `update marketing_campaigns set
      name = coalesce($3, name),
      source = coalesce($4, source),
      medium = coalesce($5, medium),
      spend_inr = coalesce($6, spend_inr),
      landing_path = coalesce($7, landing_path),
      listing_id = coalesce($8, listing_id)
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      body.id,
      body.name ?? null,
      body.source ?? null,
      body.medium ?? null,
      body.spend_inr != null ? Number(body.spend_inr) : null,
      body.landing_path ?? null,
      body.listing_id ?? null,
    ],
  );

  revalidatePath("/portal/campaigns");
  return NextResponse.json({ campaign });
}

export async function DELETE(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as { id?: string };
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await sql(`delete from marketing_campaigns where account_id=$1 and id=$2`, [
    account.id,
    body.id,
  ]);
  revalidatePath("/portal/campaigns");
  return NextResponse.json({ ok: true });
}
