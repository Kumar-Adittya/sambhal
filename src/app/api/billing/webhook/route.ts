import { NextResponse } from "next/server";
import { processRazorpayWebhook } from "@/lib/billing/webhooks";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  const result = await processRazorpayWebhook({ rawBody, signature });
  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
