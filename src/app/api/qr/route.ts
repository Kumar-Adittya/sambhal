import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  await ensureSeeded();
  const url = new URL(request.url);
  const data = url.searchParams.get("url") || url.searchParams.get("data");
  if (!data) {
    return NextResponse.json({ error: "url required" }, { status: 400 });
  }
  const dataUrl = await QRCode.toDataURL(data, {
    margin: 1,
    width: 512,
    color: { dark: "#0F3D2E", light: "#FFFFFF" },
  });
  return NextResponse.json({ dataUrl });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as {
    listing_id?: string | null;
    kind?: string;
    target_url?: string;
    slug?: string;
  };

  const kind = body.kind || "property";
  const siteSlug = body.slug || account.slug;
  let target = body.target_url;
  if (!target) {
    if (kind === "property" && body.listing_id) {
      target = `/site/${siteSlug}/property/${body.listing_id}`;
    } else {
      target = `/site/${siteSlug}`;
    }
  }

  const row = await sqlOne(
    `insert into property_qr_codes (account_id, listing_id, kind, target_url)
     values ($1,$2,$3,$4) returning *`,
    [account.id, body.listing_id ?? null, kind, target],
  );

  const dataUrl = await QRCode.toDataURL(target, {
    margin: 1,
    width: 512,
    color: { dark: "#0F3D2E", light: "#FFFFFF" },
  });

  revalidatePath("/portal/qr");
  return NextResponse.json({ qr: row, dataUrl }, { status: 201 });
}
