import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { fireAutomationTrigger } from "@/lib/automations/engine";
import { isWelcomeEligibleSource } from "@/lib/automations/welcome";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { createManualLead } from "@/lib/leads/manage";
import { logInfo } from "@/lib/observability/logger";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { getApiDealerContext } from "@/lib/session";

/** Add a lead by hand from the Leads page (signed-in dealer only). */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const limited = enforceRateLimit(request, "dealer_api", ctx.account.id);
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await createManualLead({
    accountId: ctx.account.id,
    raw: body,
    actor: { id: ctx.user.id, name: ctx.user.name },
    allowDuplicate: body.allow_duplicate === true,
  });

  if (!result.ok && result.status === 400) {
    return NextResponse.json({ error: "validation_failed", errors: result.errors }, { status: 400 });
  }
  if (!result.ok) {
    return NextResponse.json(
      { error: "possible_duplicate", duplicates: result.duplicates },
      { status: 409 },
    );
  }

  logInfo("leads.manual_create", { account_id: ctx.account.id, lead_id: result.id });
  const lead = await sqlOne<{ source: string }>(`select source from leads where id=$1`, [result.id]);
  if (isWelcomeEligibleSource(lead?.source)) {
    await fireAutomationTrigger({
      accountId: ctx.account.id,
      triggerKey: "lead_created",
      leadId: result.id,
      payload: { source: lead?.source, channel: lead?.source, via: "manual_form" },
    }).catch(() => null);
  }

  revalidatePath("/portal/leads");
  revalidatePath("/portal");
  return NextResponse.json({ ok: true, lead: { id: result.id } }, { status: 201 });
}
