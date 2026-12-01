import { NextResponse } from "next/server";
import { processRazorpayWebhook } from "@/lib/billing/webhooks";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { logError } from "@/lib/observability/logger";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "webhook", "billing");
  if (limited) return limited;

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  try {
    const result = await processRazorpayWebhook({ rawBody, signature });
    if (!result.ok) {
      logError("billing.webhook_rejected", { error: (result as { error?: string }).error });
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    logError("billing.webhook_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json({ error: "webhook_processing_failed" }, { status: 500 });
  }
}
