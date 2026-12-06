import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  billingStatementToCsv,
  getBillingStatement,
} from "@/lib/communications/billing-reports";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const format = url.searchParams.get("format");
  const statement = await getBillingStatement({
    accountId: ctx.account.id,
    from,
    to,
    limit: Number(url.searchParams.get("limit") || 100),
  });
  if (format === "csv") {
    return new NextResponse(billingStatementToCsv(statement), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="billing-statement.csv"`,
      },
    });
  }
  return NextResponse.json({ ok: true, statement });
}
