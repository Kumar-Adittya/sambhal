import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  getSyncJobErrorDetail,
  retryFailedPublishJob,
  retryFailedWebhookJob,
} from "@/lib/integrations/portals/sync-monitor";
import { getApiDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const jobId = url.searchParams.get("job_id");
  if (!kind || !jobId || (kind !== "publish" && kind !== "webhook")) {
    return NextResponse.json({ error: "kind and job_id required" }, { status: 400 });
  }
  const detail = await getSyncJobErrorDetail(account.id, kind, jobId);
  if (!detail) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ detail });
}

export async function POST(request: Request) {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "");
  const kind = String(body.kind || "");
  const jobId = String(body.job_id || "");

  if (action !== "retry") {
    return NextResponse.json({ error: "invalid_action" }, { status: 400 });
  }
  if (!jobId || (kind !== "publish" && kind !== "webhook")) {
    return NextResponse.json({ error: "kind and job_id required" }, { status: 400 });
  }

  const result =
    kind === "publish"
      ? await retryFailedPublishJob(account.id, jobId)
      : await retryFailedWebhookJob(account.id, jobId);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  revalidatePath("/portal/sync-monitor");
  revalidatePath("/portal/portal-analytics");
  return NextResponse.json({ ok: true, job_id: result.jobId });
}
