import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getInvoiceForAccount } from "@/lib/billing/subscriptions";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await ctx.params;
  const invoice = await getInvoiceForAccount(account.id, id);
  if (!invoice) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const html =
    (invoice.pdf_html as string) ||
    `<html><body><h1>${invoice.invoice_number}</h1><p>Amount: ₹${invoice.amount_inr}</p></body></html>`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${invoice.invoice_number}.html"`,
    },
  });
}
