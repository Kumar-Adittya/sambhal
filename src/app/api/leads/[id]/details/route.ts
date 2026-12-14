import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { updateLeadDetails } from "@/lib/leads/edit";
import { logInfo } from "@/lib/observability/logger";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { getApiDealerContext } from "@/lib/session";

/**
 * Edit a lead's details (name, phone, email, budget, location, property…).
 * Same rules and duplicate check as Add lead; every change goes on the timeline.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const limited = enforceRateLimit(request, "dealer_api", ctx.account.id);
  if (limited) return limited;
  const { id } = await params;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await updateLeadDetails({
    accountId: ctx.account.id,
    leadId: id,
    raw: body,
    actor: { id: ctx.user.id, name: ctx.user.name },
    allowDuplicate: body.allow_duplicate === true,
  });

  if (!result.ok) {
    if (result.status === 400) {
      return NextResponse.json({ error: "validation_failed", errors: result.errors }, { status: 400 });
    }
    if (result.error === "possible_duplicate") {
      return NextResponse.json({ error: result.error, duplicates: result.duplicates }, { status: 409 });
    }
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const changed = [
    ...result.changes.map((c) => c.field),
    ...(result.quotationChanged ? (["quotation_id"] as const) : []),
  ];
  if (changed.length > 0) {
    logInfo("leads.details_edited", {
      account_id: ctx.account.id,
      lead_id: id,
      fields: changed,
    });
    revalidatePath("/portal/leads");
    revalidatePath(`/portal/leads/${id}`);
  }
  return NextResponse.json({ ok: true, changed });
}
