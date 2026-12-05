/**
 * Staging preflight — no promotional sends.
 * Prints presence/health only; never prints secret values.
 *
 *   npx tsx scripts/verify-communications-staging.ts
 */
import { createHmac } from "node:crypto";
import {
  channelEnabled,
  validateCommunicationsEnvironment,
  communicationsProviderMode,
} from "../src/lib/communications/env";
import {
  verifyMetaWebhookSignature,
  webhookSecretMatches,
} from "../src/lib/communications/meta-signature";
import { checkMsg91Health, checkSesHealth } from "../src/lib/communications/providers";
import {
  stagingAllowlistsConfigured,
  stagingMaxBatch,
  stagingRecipientBlocked,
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

  const previousChannels = process.env.COMMUNICATIONS_ENABLED_CHANNELS;
  const previousMode = process.env.COMMUNICATIONS_PROVIDER_MODE;
  process.env.COMMUNICATIONS_ENABLED_CHANNELS = "email";
  const smsKill = channelEnabled("sms") === false;
  const emailOn = channelEnabled("email") === true;
  process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
  delete process.env.COMMUNICATIONS_ENABLED_CHANNELS;
  const emptyLiveAllOff =
    channelEnabled("sms") === false &&
    channelEnabled("email") === false &&
    channelEnabled("whatsapp") === false;
  process.env.COMMUNICATIONS_ENABLED_CHANNELS = "none";
  const noneAllOff = channelEnabled("sms") === false;
  if (previousChannels == null) delete process.env.COMMUNICATIONS_ENABLED_CHANNELS;
  else process.env.COMMUNICATIONS_ENABLED_CHANNELS = previousChannels;
  if (previousMode == null) delete process.env.COMMUNICATIONS_PROVIDER_MODE;
  else process.env.COMMUNICATIONS_PROVIDER_MODE = previousMode;

  const previousPhones = process.env.COMM_STAGING_ALLOWLIST_PHONES;
  process.env.COMM_STAGING_ALLOWLIST_PHONES = "919800000001";
  const allowOk =
    stagingRecipientBlocked({ channel: "sms", phone: "919800000001" }) === null;
  const allowBlock =
    stagingRecipientBlocked({ channel: "sms", phone: "919800000099" }) ===
    "staging_phone_not_allowlisted";
  if (previousPhones == null) delete process.env.COMM_STAGING_ALLOWLIST_PHONES;
  else process.env.COMM_STAGING_ALLOWLIST_PHONES = previousPhones;

  const dispatchAuthOk =
    webhookSecretMatches("staging-dispatch-secret!!", "staging-dispatch-secret!!") &&
    !webhookSecretMatches("staging-dispatch-secret!!", "nope");

  console.log(
    JSON.stringify(
      {
        msg91_health: msg91,
        ses_health: {
          ok: ses.ok,
          detail: ses.detail.slice(0, 120),
        },
        razorpay_key: mask(Boolean(process.env.RAZORPAY_KEY_ID?.trim())),
        wallet_topup_enabled: process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED || "0",
        wallet_topup_note:
          "Dealer Razorpay wallet top-up is deferred; admin-managed credits are the launch path.",
        embedded_signup_config: mask(
          Boolean(process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim()),
        ),
        channel_kill_switch_ok: smsKill && emailOn,
        empty_live_channels_all_off: emptyLiveAllOff,
        none_channels_all_off: noneAllOff,
        staging_allowlist_logic_ok: allowOk && allowBlock,
        dispatch_secret_compare_ok: dispatchAuthOk,
        staging_max_batch: stagingMaxBatch(),
        razorpay_wallet_topup_required: false,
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
  if (
    !smsKill ||
    !emailOn ||
    !emptyLiveAllOff ||
    !noneAllOff ||
    !allowOk ||
    !allowBlock ||
    !dispatchAuthOk
  ) {
    console.error("FAIL: staging control helpers misbehave");
    process.exit(1);
  }
  console.log("PASS: staging preflight completed (no messages sent)");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
