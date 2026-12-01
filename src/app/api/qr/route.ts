import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  buildQrDataUrl,
  ensureScanAbsoluteUrl,
  requestOrigin,
  withQrParam,
} from "@/lib/qr-server";
import { isQrTemplateId } from "@/lib/qr-templates";

export async function GET(request: Request) {
  await ensureSeeded();
  const url = new URL(request.url);
  const data = url.searchParams.get("url") || url.searchParams.get("data");
  const templateId = url.searchParams.get("template") || "classic";
  if (!data) {
    return NextResponse.json({ error: "url required" }, { status: 400 });
  }
  const dataUrl = await buildQrDataUrl(data, templateId);
  return NextResponse.json({ dataUrl });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as {
    listing_id?: string | null;
    kind?: string;
    target_url?: string;
    slug?: string;
    template_id?: string;
  };

  const kind = body.kind || "property";
  if (!["property", "microsite", "visiting_card"].includes(kind)) {
    return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
  }

  const templateId = isQrTemplateId(body.template_id) ? body.template_id : "classic";
  const siteSlug = body.slug || account.slug;

  let target = body.target_url?.trim();
  if (!target) {
    if (kind === "property" && body.listing_id) {
      target = `/site/${siteSlug}/property/${body.listing_id}`;
    } else {
      target = `/site/${siteSlug}`;
    }
  }

  // Normalize to path for portability; absolute URLs are resolved at scan/export time
  if (/^https?:\/\//i.test(target)) {
    try {
      const u = new URL(target);
      target = `${u.pathname}${u.search}`;
    } catch {
      /* keep as-is */
    }
  }

  if (kind === "property" && !body.listing_id) {
    return NextResponse.json({ error: "listing_id required for property QR" }, { status: 400 });
  }

  const row = await sqlOne<{
    id: string;
    listing_id: string | null;
    kind: string;
    target_url: string;
    template_id: string;
  }>(
    `insert into property_qr_codes (account_id, listing_id, kind, target_url, template_id)
     values ($1,$2,$3,$4,$5) returning *`,
    [account.id, body.listing_id ?? null, kind, target, templateId],
  );

  if (!row) {
    return NextResponse.json({ error: "Failed to create QR" }, { status: 500 });
  }

  const storedTarget = withQrParam(target, row.id);
  const updated = await sqlOne(
    `update property_qr_codes set target_url = $2 where id = $1 and account_id = $3 returning *`,
    [row.id, storedTarget, account.id],
  );

  const origin = requestOrigin(request);
  const absolute = ensureScanAbsoluteUrl(storedTarget, row.id, origin);
  const dataUrl = await buildQrDataUrl(absolute, templateId);

  revalidatePath("/portal/qr");
  return NextResponse.json(
    { qr: updated || { ...row, target_url: storedTarget }, dataUrl, absoluteUrl: absolute },
    { status: 201 },
  );
}
