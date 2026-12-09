import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { MAX_IMPORT_BYTES } from "@/lib/leads/csv";
import { commitLeadImport, previewLeadImport } from "@/lib/leads/manage";
import { logInfo } from "@/lib/observability/logger";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { getApiDealerContext } from "@/lib/session";

/**
 * CSV lead import.
 *  mode "preview": validate headers + every row, report valid / invalid / duplicate. Saves nothing.
 *  mode "commit":  re-validate and import valid rows (and duplicates only if asked) in one transaction.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const limited = enforceRateLimit(request, "dealer_api", ctx.account.id);
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const csv = typeof body.csv === "string" ? body.csv : "";
  if (!csv.trim()) return NextResponse.json({ error: "Choose a CSV file first" }, { status: 400 });
  if (csv.length > MAX_IMPORT_BYTES) {
    return NextResponse.json({ error: "The file is too big. Keep it under 2 MB." }, { status: 413 });
  }
  const consentConfirmed = body.consent_confirmed === true;

  if (body.mode === "commit") {
    const result = await commitLeadImport({
      accountId: ctx.account.id,
      csvText: csv,
      consentConfirmed,
      includeDuplicates: body.include_duplicates === true,
      actor: { id: ctx.user.id, name: ctx.user.name },
      fileName: typeof body.file_name === "string" ? body.file_name : null,
    });
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    logInfo("leads.csv_import", { account_id: ctx.account.id, imported: result.imported });
    revalidatePath("/portal/leads");
    revalidatePath("/portal");
    return NextResponse.json(result, { status: 201 });
  }

  const preview = await previewLeadImport(ctx.account.id, csv, { consentConfirmed });
  return NextResponse.json(preview, { status: preview.ok ? 200 : 400 });
}
