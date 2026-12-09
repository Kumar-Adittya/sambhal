import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getLeadDeleteImpact, reactivateLead } from "@/lib/leads/manage";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { getApiDealerContext } from "@/lib/session";

/** What a permanent delete would remove / unlink (for the confirm dialog). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;
  const impact = await getLeadDeleteImpact(ctx.account.id, id);
  if (!impact) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ impact });
}

/** Bring an archived lead back into the active list. */
export async function POST(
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
  const result = await reactivateLead({
    accountId: ctx.account.id,
    leadId: id,
    status: typeof body.status === "string" ? body.status : undefined,
    actor: { id: ctx.user.id, name: ctx.user.name },
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  revalidatePath("/portal/leads");
  revalidatePath(`/portal/leads/${id}`);
  return NextResponse.json({ ok: true });
}
