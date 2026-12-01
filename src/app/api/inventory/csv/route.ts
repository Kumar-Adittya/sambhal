import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import {
  INVENTORY_CSV_TEMPLATE,
  confirmImportJob,
  createImportJob,
  exportInventoryCsv,
  listExportHistory,
  listImportHistory,
  previewImportJob,
} from "@/lib/inventory/csv";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "csv_import", account.id);
  if (limited) return limited;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "history";

  if (action === "template") {
    return new NextResponse(INVENTORY_CSV_TEMPLATE, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sambhal-inventory-template.csv"',
      },
    });
  }

  if (action === "export") {
    const gate = await requireFeature(account.id, "csv_import");
    // Allow export even if import gated for growth+ demos — fall back to inventory feature
    if (!gate.allowed) {
      const inv = await requireFeature(account.id, "inventory");
      if (!inv.allowed) return NextResponse.json(gate, { status: 402 });
    }
    const result = await exportInventoryCsv(account.id, {
      brandId: url.searchParams.get("brand_id") || undefined,
      projectId: url.searchParams.get("project_id") || undefined,
      userId: user.id,
    });
    return new NextResponse(result.csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
      },
    });
  }

  const [imports, exports] = await Promise.all([
    listImportHistory(account.id),
    listExportHistory(account.id),
  ]);
  return NextResponse.json({ imports, exports });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "csv_import", account.id);
  if (limited) return limited;
  const gate = await requireFeature(account.id, "csv_import");
  // Phase 9: enforce entitlements for all tenants including demo (overrides + suspension).
  if (!gate.allowed) {
    return NextResponse.json(gate, { status: 402 });
  }

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file required" }, { status: 400 });
    }
    const text = await file.text();
    const job = await createImportJob({
      accountId: account.id,
      userId: user.id,
      filename: file.name,
      brandId: form.get("brand_id") ? String(form.get("brand_id")) : null,
      projectId: form.get("project_id") ? String(form.get("project_id")) : null,
      text,
    });
    const preview = await previewImportJob(account.id, job!.id);
    return NextResponse.json({ ok: true, job_id: job?.id, preview }, { status: 201 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "upload");

  if (action === "upload") {
    if (!body.csv_text) {
      return NextResponse.json({ error: "csv_text required" }, { status: 400 });
    }
    const job = await createImportJob({
      accountId: account.id,
      userId: user.id,
      filename: body.filename ? String(body.filename) : "upload.csv",
      brandId: body.brand_id ? String(body.brand_id) : null,
      projectId: body.project_id ? String(body.project_id) : null,
      text: String(body.csv_text),
    });
    const preview = await previewImportJob(account.id, job!.id);
    return NextResponse.json({ ok: true, job_id: job?.id, preview }, { status: 201 });
  }

  if (action === "preview" && body.job_id) {
    const preview = await previewImportJob(account.id, String(body.job_id));
    return NextResponse.json({ ok: true, preview });
  }

  if (action === "confirm" && body.job_id) {
    const stats = await confirmImportJob(account.id, String(body.job_id), {
      mode: (body.mode as "create" | "update" | "upsert") || "upsert",
      overwrite: Boolean(body.overwrite),
    });
    revalidatePath("/portal/properties");
    revalidatePath("/portal");
    return NextResponse.json({ ok: true, stats });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
