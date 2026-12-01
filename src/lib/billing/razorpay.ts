import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type RazorpayMode = "live" | "test" | "demo";

export function getRazorpayMode(): RazorpayMode {
  const key = process.env.RAZORPAY_KEY_ID?.trim();
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!key || !secret) return "demo";
  if (key.startsWith("rzp_test_") || process.env.RAZORPAY_MODE === "test") return "test";
  return "live";
}

export function getRazorpayCredentials() {
  return {
    keyId: process.env.RAZORPAY_KEY_ID?.trim() || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "",
    mode: getRazorpayMode(),
  };
}

function basicAuthHeader(keyId: string, keySecret: string) {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

/** Create Razorpay order (or demo order id). Amount is INR rupees → paise. */
export async function createRazorpayOrder(input: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  order_id: string;
  amount_paise: number;
  currency: string;
  mode: RazorpayMode;
  key_id: string | null;
  demo: boolean;
}> {
  const creds = getRazorpayCredentials();
  const amountPaise = Math.round(Number(input.amountInr) * 100);
  if (creds.mode === "demo") {
    return {
      order_id: `order_demo_${randomBytes(8).toString("hex")}`,
      amount_paise: amountPaise,
      currency: "INR",
      mode: "demo",
      key_id: null,
      demo: true,
    };
  }

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(creds.keyId, creds.keySecret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: input.receipt.slice(0, 40),
      notes: input.notes || {},
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json()) as { id?: string; error?: { description?: string } };
  if (!res.ok || !json.id) {
    throw new Error(json.error?.description || `razorpay_order_failed_${res.status}`);
  }
  return {
    order_id: json.id,
    amount_paise: amountPaise,
    currency: "INR",
    mode: creds.mode,
    key_id: creds.keyId,
    demo: false,
  };
}

export function signRazorpayPayment(orderId: string, paymentId: string, secret: string) {
  return createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

export function verifyRazorpayPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const creds = getRazorpayCredentials();
  const secret =
    creds.mode === "demo"
      ? process.env.RAZORPAY_DEMO_SIGNING_SECRET?.trim() ||
        process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
        "sambhal-demo-razorpay-signing"
      : creds.keySecret;
  if (!secret || !input.signature) return false;
  const expected = signRazorpayPayment(input.orderId, input.paymentId, secret);
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(input.signature);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string | null) {
  const secret = getRazorpayCredentials().webhookSecret;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Demo/test helper: mint a valid signature for server-side verification flows. */
export function mintDemoPaymentSignature(orderId: string, paymentId: string) {
  const secret =
    process.env.RAZORPAY_DEMO_SIGNING_SECRET?.trim() ||
    process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
    "sambhal-demo-razorpay-signing";
  return signRazorpayPayment(orderId, paymentId, secret);
}
