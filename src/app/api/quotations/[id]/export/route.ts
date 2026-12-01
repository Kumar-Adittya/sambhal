import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import {
  buildQuotationDocx,
  buildQuotationXlsx,
} from "@/lib/quotation-export-server";
import type { QuotationExportInput } from "@/lib/quotation";
import { getApiDealerContext } from "@/lib/session";

async function loadExportPayload(accountId: string, id: string) {
  return sqlOne<
    QuotationExportInput & {
      id: string;
    }
  >(
    `select
      q.*,
      l.property_code,
      l.title as property_title,
      l.locality as property_locality,
      l.city as property_city,
      l.property_type,
      l.bhk,
      l.area,
      l.area_unit,
      p.business_name as dealer_name,
      coalesce(p.whatsapp_number, p.mobile) as dealer_phone
     from quotations q
     left join listings l on l.id = q.listing_id
     left join dealer_profiles p on p.account_id = q.account_id
     where q.account_id=$1 and q.id=$2`,
    [accountId, id],
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await params;
  const format = new URL(request.url).searchParams.get("format") || "xlsx";

  const quotation = await loadExportPayload(account.id, id);
  if (!quotation) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  if (format === "docx" || format === "word") {
    const buffer = await buildQuotationDocx(quotation);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${quotation.quotation_number}.docx"`,
      },
    });
  }

  const buffer = buildQuotationXlsx(quotation);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${quotation.quotation_number}.xlsx"`,
    },
  });
}
