import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { MERGE_FIELDS, mergeLeads, type MergeField } from "@/lib/leads/manage";
import { logInfo } from "@/lib/observability/logger";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { getApiDealerContext } from "@/lib/session";

/** Merge one lead into another after the user reviewed field values. */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const limited = enforceRateLimit(request, "dealer_api", ctx.account.id);
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const rawChoices = (body.choices || {}) as Record<string, unknown>;
  const choices: Partial<Record<MergeField, "keep" | "merge">> = {};
  for (const f of MERGE_FIELDS) {
    if (rawChoices[f] === "keep" || rawChoices[f] === "merge") choices[f] = rawChoices[f];
  }
  const result = await mergeLeads({
    accountId: ctx.account.id,
    keepId: String(body.keep_id || ""),
    mergeId: String(body.merge_id || ""),
    choices,
    actor: { id: ctx.user.id, name: ctx.user.name },
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  logInfo("leads.merge", { account_id: ctx.account.id, keep_id: result.keepId });
  revalidatePath("/portal/leads");
  revalidatePath(`/portal/leads/${result.keepId}`);
  return NextResponse.json(result);
}
