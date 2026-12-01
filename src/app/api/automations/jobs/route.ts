import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  listAutomationJobs,
  processAutomationJobs,
  retryAutomationJob,
  fireAutomationTrigger,
} from "@/lib/automations/engine";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const jobs = await listAutomationJobs(account.id, 80);
  return NextResponse.json({ jobs });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  if (body.action === "process") {
    const result = await processAutomationJobs({
      accountId: account.id,
      limit: Number(body.limit || 15),
    });
    revalidatePath("/portal/automations");
    return NextResponse.json(result);
  }

  if (body.action === "retry" && body.job_id) {
    const result = await retryAutomationJob(account.id, String(body.job_id));
    revalidatePath("/portal/automations");
    return NextResponse.json(result);
  }

  if (body.action === "fire" && body.trigger_key) {
    const result = await fireAutomationTrigger({
      accountId: account.id,
      triggerKey: String(body.trigger_key),
      leadId: body.lead_id ? String(body.lead_id) : null,
      visitId: body.visit_id ? String(body.visit_id) : null,
      demo: account.is_demo,
      payload: (body.payload as Record<string, unknown>) || {},
    });
    const processed = await processAutomationJobs({ accountId: account.id, limit: 20 });
    revalidatePath("/portal/automations");
    return NextResponse.json({ ...result, processed });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
