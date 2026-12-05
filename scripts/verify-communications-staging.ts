/**
 * Staging preflight — no promotional sends.
 * Prints presence/health only; never prints secret values.
 *
 *   npx tsx scripts/verify-communications-staging.ts
 */
import { createHmac } from "node:crypto";
import {
  validateCommunicationsEnvironment,
  communicationsProviderMode,
} from "../src/lib/communications/env";
import { verifyMetaWebhookSignature } from "../src/lib/communications/meta-signature";
import { checkMsg91Health, checkSesHealth } from "../src/lib/communications/providers";
import {
  stagingAllowlistsConfigured,
  stagingMaxBatch,
} from "../src/lib/communications/staging-controls";

function mask(present: boolean) {
  return present ? "present" : "MISSING";
}

async function main() {
  const env = validateCommunicationsEnvironment();
  const mode = communicationsProviderMode();

  console.log("=== Communications staging preflight ===");
  console.log(
    JSON.stringify(
      {
        mode,
        production_like: env.production,
        env_ok: env.ok,
        blockers: env.blockers,
        checks: env.checks.map((c) => ({
          name: c.name,
          required: c.required,
          present: c.present,
        })),
        staging_allowlist_configured: stagingAllowlistsConfigured(),
        staging_max_batch: stagingMaxBatch(),
      },
      null,
      2,
    ),
  );

  // Signature unit check (local crypto only)
  const secret = process.env.WHATSAPP_APP_SECRET?.trim() || "staging-local-test-secret-32chars";
  const body = '{"object":"whatsapp_business_account"}';
  const good =
    "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  const validOk = verifyMetaWebhookSignature(body, good, secret);
  const invalidOk = verifyMetaWebhookSignature(body, "sha256=deadbeef", secret);
  console.log(
    JSON.stringify(
      {
        webhook_signature_valid_case: validOk,
        webhook_signature_invalid_rejected: invalidOk === false,
      },
      null,
      2,
    ),
  );

  const msg91 = await checkMsg91Health();
  const ses = await checkSesHealth();
  console.log(
    JSON.stringify(
      {
        msg91_health: msg91,
        ses_health: {
          ok: ses.ok,
          detail: ses.detail.slice(0, 120),
        },
        razorpay_key: mask(Boolean(process.env.RAZORPAY_KEY_ID?.trim())),
        embedded_signup_config: mask(
          Boolean(process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim()),
        ),
      },
      null,
      2,
    ),
  );

  if (mode === "live" && !env.ok) {
    console.error("FAIL: live/staging env incomplete");
    process.exit(1);
  }
  if (!validOk || invalidOk !== false) {
    console.error("FAIL: signature verification helpers misbehave");
    process.exit(1);
  }
  console.log("PASS: staging preflight completed (no messages sent)");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
