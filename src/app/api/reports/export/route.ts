import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { ensureSeeded } from "@/lib/db";
import {
  isReportType,
  reportToCsv,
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
  const format = (url.searchParams.get("format") || "csv").toLowerCase();
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  if (!isReportType(typeParam)) {
    return NextResponse.json({ error: "Unknown report type" }, { status: 400 });
  }

  const report = await runCustomReport(account.id, typeParam as ReportType, { from, to });
  const stamp = new Date().toISOString().slice(0, 10);
  const base = `sambhal-${typeParam}-${stamp}`;

  if (format === "xlsx" || format === "excel") {
    const sheetRows = report.rows.map((row) => {
      const out: Record<string, string | number | boolean | null> = {};
      for (const col of report.columns) {
        out[col.label] = row[col.key] ?? null;
      }
      return out;
    });
    const ws = XLSX.utils.json_to_sheet(sheetRows.length ? sheetRows : [{}]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, report.title.slice(0, 31) || "Report");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      },
    });
  }

  const csv = reportToCsv(report);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${base}.csv"`,
    },
  });
}
