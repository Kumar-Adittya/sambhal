#!/usr/bin/env node
/**
 * Staging/production environment inventory check.
 * Prints presence / classification only — NEVER prints secret values.
 *
 * Usage:
 *   node scripts/validate-staging-env.mjs
 *   STAGING_STRICT=1 node scripts/validate-staging-env.mjs
 */
const STRICT = ["1", "true", "yes", "on"].includes(
  (process.env.STAGING_STRICT || "").trim().toLowerCase(),
);

/** @type {Array<{name:string,purpose:string,required:'always'|'staging_live'|'channel'|'optional',secret:boolean,rule:string}>} */
const INVENTORY = [
  { name: "DATABASE_URL", purpose: "Postgres connection", required: "staging_live", secret: true, rule: "postgresql://… required on staging host" },
  { name: "DATABASE_URL_UNPOOLED", purpose: "Unpooled migrate URL", required: "optional", secret: true, rule: "Preferred for migrate.mjs" },
  { name: "APP_ORIGIN", purpose: "Public HTTPS origin", required: "staging_live", secret: false, rule: "https://… no trailing slash preferred" },
  { name: "NEXT_PUBLIC_APP_URL", purpose: "Public URL fallback", required: "optional", secret: false, rule: "Same as APP_ORIGIN if set" },
  { name: "NODE_ENV", purpose: "Runtime mode", required: "staging_live", secret: false, rule: "production on staging host" },
  { name: "VERCEL_ENV", purpose: "Vercel environment", required: "optional", secret: false, rule: "preview|production" },
  { name: "PORTAL_CREDENTIALS_KEY", purpose: "Credential encryption", required: "staging_live", secret: true, rule: "≥16 chars, not placeholder" },
  { name: "PORTAL_WEBHOOK_SECRET", purpose: "Portal webhook auth", required: "optional", secret: true, rule: "≥16 chars when portals live" },
  { name: "COMMUNICATIONS_PROVIDER_MODE", purpose: "mock|live gate", required: "staging_live", secret: false, rule: "live on staging; mock forbidden on prod-like" },
  { name: "COMMUNICATIONS_ENABLED_CHANNELS", purpose: "Channel kill switch", required: "staging_live", secret: false, rule: "none until channel verified; then csv" },
  { name: "COMM_DISPATCH_SECRET", purpose: "Dispatch cron auth", required: "staging_live", secret: true, rule: "≥16 chars; CRON_SECRET may fallback" },
  { name: "CRON_SECRET", purpose: "Vercel cron Bearer", required: "optional", secret: true, rule: "Set on Vercel Cron hosts" },
  { name: "COMM_STAGING_MAX_BATCH", purpose: "Staging batch cap", required: "optional", secret: false, rule: "1 recommended initially" },
  { name: "COMM_STAGING_ALLOWLIST_PHONES", purpose: "SMS/WA allowlist", required: "optional", secret: false, rule: "Required before live SMS/WA blasts" },
  { name: "COMM_STAGING_ALLOWLIST_EMAILS", purpose: "Email allowlist", required: "optional", secret: false, rule: "Required before live email blasts" },
  { name: "COMMUNICATIONS_WALLET_TOPUP_ENABLED", purpose: "Dealer wallet Checkout", required: "optional", secret: false, rule: "Must stay 0 unless authorized" },
  { name: "WHATSAPP_APP_SECRET", purpose: "Meta webhook HMAC", required: "channel", secret: true, rule: "Required when WhatsApp enabled" },
  { name: "WHATSAPP_WEBHOOK_VERIFY_TOKEN", purpose: "Webhook verify challenge", required: "channel", secret: true, rule: "Or WHATSAPP_VERIFY_TOKEN" },
  { name: "WHATSAPP_VERIFY_TOKEN", purpose: "Webhook verify alias", required: "optional", secret: true, rule: "Alias for verify token" },
  { name: "WHATSAPP_REQUIRE_SIGNATURE", purpose: "Force signature", required: "staging_live", secret: false, rule: "1 on staging/live" },
  { name: "WHATSAPP_ACCESS_TOKEN", purpose: "Legacy platform token", required: "optional", secret: true, rule: "Prefer per-tenant encrypted tokens" },
  { name: "META_APP_ID", purpose: "Embedded Signup app", required: "optional", secret: false, rule: "Required for Embedded Signup" },
  { name: "META_APP_SECRET", purpose: "Meta OAuth secret", required: "optional", secret: true, rule: "Required for Embedded Signup" },
  { name: "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID", purpose: "ES config id", required: "optional", secret: false, rule: "Meta ES configuration id" },
  { name: "WHATSAPP_GRAPH_VERSION", purpose: "Graph API version", required: "optional", secret: false, rule: "e.g. v21.0" },
  { name: "MSG91_AUTH_KEY", purpose: "SMS auth", required: "channel", secret: true, rule: "When sms enabled" },
  { name: "MSG91_SENDER_ID", purpose: "SMS sender", required: "channel", secret: false, rule: "DLT-approved sender" },
  { name: "MSG91_TEMPLATE_ID", purpose: "SMS template", required: "channel", secret: false, rule: "DLT template id" },
  { name: "MSG91_WEBHOOK_SECRET", purpose: "SMS webhook", required: "channel", secret: true, rule: "When sms enabled" },
  { name: "SES_FROM_EMAIL", purpose: "Verified sender", required: "channel", secret: false, rule: "When email enabled" },
  { name: "AWS_REGION", purpose: "SES region", required: "channel", secret: false, rule: "When email enabled" },
  { name: "AWS_ACCESS_KEY_ID", purpose: "SES IAM", required: "channel", secret: true, rule: "Or instance role" },
  { name: "AWS_SECRET_ACCESS_KEY", purpose: "SES IAM secret", required: "channel", secret: true, rule: "Or instance role" },
  { name: "SES_WEBHOOK_SECRET", purpose: "SES/SNS webhook", required: "channel", secret: true, rule: "When email enabled" },
  { name: "EXOTEL_API_KEY", purpose: "Voice API", required: "channel", secret: true, rule: "When voice live/sandbox proofs" },
  { name: "EXOTEL_API_TOKEN", purpose: "Voice token", required: "channel", secret: true, rule: "When voice enabled" },
  { name: "EXOTEL_SID", purpose: "Exotel SID", required: "channel", secret: false, rule: "Account SID" },
  { name: "EXOTEL_CALLER_ID", purpose: "Caller ID", required: "channel", secret: false, rule: "Authorized caller id" },
  { name: "EXOTEL_WEBHOOK_SECRET", purpose: "Voice webhook", required: "channel", secret: true, rule: "Signed status callbacks" },
  { name: "VOICE_PROVIDER_MODE", purpose: "mock|sandbox|live", required: "optional", secret: false, rule: "sandbox for staging proofs" },
  { name: "VOICE_LIVE_AUTHORIZED", purpose: "PSTN gate", required: "optional", secret: false, rule: "Must remain false until authorized" },
  { name: "VOICE_DISPATCH_SECRET", purpose: "Voice cron auth", required: "optional", secret: true, rule: "Falls back to COMM/CRON" },
  { name: "RAZORPAY_KEY_ID", purpose: "Payments key", required: "optional", secret: false, rule: "rzp_test_ for staging" },
  { name: "RAZORPAY_KEY_SECRET", purpose: "Payments secret", required: "optional", secret: true, rule: "Test secret" },
  { name: "RAZORPAY_WEBHOOK_SECRET", purpose: "Payment webhooks", required: "optional", secret: true, rule: "HMAC secret" },
  { name: "RAZORPAY_MODE", purpose: "test|live", required: "optional", secret: false, rule: "test on staging" },
  { name: "OBJECT_STORAGE_DRIVER", purpose: "local|s3", required: "optional", secret: false, rule: "s3 for multi-instance staging" },
  { name: "S3_BUCKET", purpose: "Object bucket", required: "optional", secret: false, rule: "When driver=s3" },
  { name: "OBJECT_STORAGE_SIGNING_SECRET", purpose: "Local signed URLs", required: "optional", secret: true, rule: "When driver=local" },
  { name: "REDIS_URL", purpose: "Redis (not used)", required: "optional", secret: true, rule: "NOT USED — Postgres queues" },
];

function isWeak(value) {
  const v = (value || "").trim();
  if (!v) return true;
  if (v.length < 16) return true;
  return ["changeme", "secret", "password", "test", "demo", "placeholder", "replace-with"].some((w) =>
    v.toLowerCase().includes(w),
  );
}

function present(name) {
  return Boolean(process.env[name]?.trim());
}

function classify(row) {
  const value = process.env[row.name];
  const isPresent = present(row.name);
  let status = isPresent ? "PRESENT" : "MISSING";
  if (isPresent && row.secret && isWeak(value)) status = "WEAK";
  return status;
}

function main() {
  const mode = (process.env.COMMUNICATIONS_PROVIDER_MODE || "").trim().toLowerCase();
  const channels = (process.env.COMMUNICATIONS_ENABLED_CHANNELS || "")
    .trim()
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  console.log("validate-staging-env: inventory (values never printed)");
  console.log(`mode=${mode || "unset"} channels=${channels.join(",") || "(empty)"} strict=${STRICT}`);

  let blockers = 0;
  for (const row of INVENTORY) {
    const status = classify(row);
    const channelNeeded =
      row.required === "channel" &&
      ((row.name.startsWith("WHATSAPP") || row.name.startsWith("META_") || row.name === "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID")
        ? channels.includes("whatsapp")
        : row.name.startsWith("MSG91")
          ? channels.includes("sms")
          : row.name.startsWith("SES") || row.name.startsWith("AWS_")
            ? channels.includes("email")
            : row.name.startsWith("EXOTEL") || row.name.startsWith("VOICE_")
              ? true
              : false);

    const requiredNow =
      row.required === "always" ||
      (STRICT && row.required === "staging_live") ||
      (STRICT && channelNeeded);

    const line = `${status.padEnd(8)} ${row.secret ? "SECRET" : "PUBLIC"} ${row.name} — ${row.purpose}`;
    console.log(line);

    if (requiredNow && (status === "MISSING" || status === "WEAK")) {
      blockers += 1;
      console.log(`         BLOCKER: ${row.rule}`);
    }
  }

  if (STRICT && mode === "mock") {
    blockers += 1;
    console.log("BLOCKER: COMMUNICATIONS_PROVIDER_MODE=mock forbidden under STAGING_STRICT");
  }

  if (blockers > 0) {
    console.error(`validate-staging-env: FAIL (${blockers} blocker(s))`);
    process.exit(1);
  }
  console.log("validate-staging-env: PASS (presence checks only; not provider verification)");
}

main();
