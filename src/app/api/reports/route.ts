import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import {
  REPORT_CATALOG,
  getOverallReport,
  isReportType,
  runCustomReport,
  type ReportType,
} from "@/lib/reports";
import { getApiDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const typeParam = url.searchParams.get("type") || "overall";
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const range = { from, to };

  if (url.searchParams.get("catalog") === "1") {
    return NextResponse.json({ catalog: REPORT_CATALOG });
  }

  if (!isReportType(typeParam)) {
    return NextResponse.json(
      { error: "Unknown report type", catalog: REPORT_CATALOG },
      { status: 400 },
    );
  }

  const type = typeParam as ReportType;
  if (type === "overall" && url.searchParams.get("view") !== "table") {
    const overall = await getOverallReport(account.id, range);
    return NextResponse.json({ type, overall, catalog: REPORT_CATALOG });
  }

  const report = await runCustomReport(account.id, type, range);
  return NextResponse.json({ report, catalog: REPORT_CATALOG });
}
