/**
 * Production configuration validation for communications channels.
 * Fail-closed in production / live mode. Never logs secret values.
 */

export type CommEnvCheck = {
  name: string;
  present: boolean;
  required: boolean;
  note: string;
};

function present(name: string) {
  return Boolean(process.env[name]?.trim());
}

function isWeakSecret(value: string | undefined) {
  const v = value?.trim() || "";
  if (!v) return true;
  if (v.length < 16) return true;
  const weak = ["changeme", "secret", "password", "test", "demo", "placeholder"];
  return weak.some((w) => v.toLowerCase().includes(w));
}

export function communicationsProviderMode(): "mock" | "live" | "unset" {
  const mode = process.env.COMMUNICATIONS_PROVIDER_MODE?.trim().toLowerCase();
  if (mode === "mock") return "mock";
  if (mode === "live") return "live";
  return "unset";
}

export function isCommunicationsProductionHost() {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    communicationsProviderMode() === "live"
  );
}

/**
 * Per-channel kill switch.
 * - Explicit list (e.g. `email` or `sms,whatsapp`) enables only those channels.
 * - `none` / `off` / `disabled` disables all.
 * - Empty/unset: fail-closed on live/production-like hosts (all off); open on local mock/dev.
 */
export function channelEnabled(channel: "sms" | "email" | "whatsapp") {
  const raw = process.env.COMMUNICATIONS_ENABLED_CHANNELS?.trim().toLowerCase();
  if (!raw) {
    return !isCommunicationsProductionHost();
  }
  if (raw === "none" || raw === "off" || raw === "disabled") return false;
  return raw.split(",").map((s) => s.trim()).filter(Boolean).includes(channel);
}

/**
 * Dealer self-serve Razorpay wallet top-up. Default OFF so launch can use
 * admin-managed credits. Set COMMUNICATIONS_WALLET_TOPUP_ENABLED=1 to reactivate.
 * Does not affect SaaS subscription Razorpay checkout.
 */
export function isCommunicationsWalletTopupEnabled() {
  const raw = process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * Phase 10 policy: debit communications wallet on live inbox agent sends.
 * Default OFF — campaigns already reserve/settle; inbox remains care-window unless enabled.
 */
export function isWhatsAppInboxWalletDebitEnabled() {
  const raw = process.env.WHATSAPP_INBOX_WALLET_DEBIT?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

export function validateCommunicationsEnvironment(input?: {
  channels?: Array<"sms" | "email" | "whatsapp">;
}): {
  ok: boolean;
  production: boolean;
  mode: "mock" | "live" | "unset";
  checks: CommEnvCheck[];
  blockers: string[];
} {
  const production = isCommunicationsProductionHost();
  const mode = communicationsProviderMode();
  const channels = input?.channels || (["sms", "email", "whatsapp"] as const).filter((c) =>
    channelEnabled(c),
  );

  const checks: CommEnvCheck[] = [
    {
      name: "COMMUNICATIONS_PROVIDER_MODE",
      present: mode !== "unset",
      required: production,
      note: production
        ? "Must be live in production. mock is rejected."
        : "mock for local/demo; live for real providers.",
    },
    {
      name: "COMM_DISPATCH_SECRET",
      present: present("COMM_DISPATCH_SECRET") && !isWeakSecret(process.env.COMM_DISPATCH_SECRET),
      required: production,
      note: "Shared secret for internal dispatch cron. Min 16 chars; no placeholder values.",
    },
  ];

  if (channels.includes("sms")) {
    checks.push(
      {
        name: "MSG91_AUTH_KEY",
        present: present("MSG91_AUTH_KEY"),
        required: production && mode === "live",
        note: "MSG91 auth key for live SMS.",
      },
      {
        name: "MSG91_SENDER_ID",
        present: present("MSG91_SENDER_ID"),
        required: production && mode === "live",
        note: "Approved sender header.",
      },
      {
        name: "MSG91_TEMPLATE_ID",
        present: present("MSG91_TEMPLATE_ID"),
        required: production && mode === "live",
        note: "DLT-approved flow/template id.",
      },
      {
        name: "MSG91_WEBHOOK_SECRET",
        present:
          present("MSG91_WEBHOOK_SECRET") && !isWeakSecret(process.env.MSG91_WEBHOOK_SECRET),
        required: production && mode === "live",
        note: "Delivery webhook shared secret.",
      },
    );
  }

  if (channels.includes("email")) {
    checks.push(
      {
        name: "SES_FROM_EMAIL",
        present: present("SES_FROM_EMAIL"),
        required: production && mode === "live",
        note: "Verified SES sender identity.",
      },
      {
        name: "AWS_REGION",
        present: present("AWS_REGION"),
        required: production && mode === "live",
        note: "AWS region for SES.",
      },
      {
        name: "AWS_ACCESS_KEY_ID",
        present: present("AWS_ACCESS_KEY_ID"),
        required: production && mode === "live",
        note: "IAM access key with ses:SendEmail (or instance role).",
      },
      {
        name: "AWS_SECRET_ACCESS_KEY",
        present: present("AWS_SECRET_ACCESS_KEY"),
        required: production && mode === "live",
        note: "IAM secret (prefer IAM role in AWS).",
      },
      {
        name: "SES_WEBHOOK_SECRET",
        present: present("SES_WEBHOOK_SECRET") && !isWeakSecret(process.env.SES_WEBHOOK_SECRET),
        required: production && mode === "live",
        note: "Shared secret or SNS subscription auth for bounce/complaint.",
      },
    );
  }

  if (channels.includes("whatsapp")) {
    checks.push(
      {
        name: "WHATSAPP_APP_SECRET",
        present: present("WHATSAPP_APP_SECRET") && !isWeakSecret(process.env.WHATSAPP_APP_SECRET),
        required: production,
        note: "Meta app secret for X-Hub-Signature-256. Required in production.",
      },
      {
        name: "WHATSAPP_VERIFY_TOKEN",
        present: present("WHATSAPP_VERIFY_TOKEN") || present("WHATSAPP_WEBHOOK_VERIFY_TOKEN"),
        required: false,
        note: "Optional global verify token; dealers may use per-account tokens.",
      },
    );
  }

  // Razorpay wallet top-up is deferred; only validate when explicitly re-enabled.
  // SaaS subscription checkout uses the same keys via billing env, not this gate.
  if (isCommunicationsWalletTopupEnabled()) {
    checks.push(
      {
        name: "RAZORPAY_KEY_ID",
        present: present("RAZORPAY_KEY_ID"),
        required: production,
        note: "Required when COMMUNICATIONS_WALLET_TOPUP_ENABLED=1.",
      },
      {
        name: "RAZORPAY_KEY_SECRET",
        present: present("RAZORPAY_KEY_SECRET"),
        required: production,
        note: "Required when COMMUNICATIONS_WALLET_TOPUP_ENABLED=1.",
      },
      {
        name: "RAZORPAY_WEBHOOK_SECRET",
        present:
          present("RAZORPAY_WEBHOOK_SECRET") &&
          !isWeakSecret(process.env.RAZORPAY_WEBHOOK_SECRET),
        required: production,
        note: "Webhook HMAC secret for wallet top-up credits.",
      },
    );
  }

  const blockers: string[] = [];
  if (production && mode === "mock") {
    blockers.push("COMMUNICATIONS_PROVIDER_MODE=mock is forbidden in production.");
  }
  if (production && mode === "unset") {
    blockers.push("COMMUNICATIONS_PROVIDER_MODE must be set to live in production.");
  }
  for (const check of checks) {
    if (check.required && !check.present) {
      blockers.push(`${check.name}: ${check.note}`);
    }
  }

  return { ok: blockers.length === 0, production, mode, checks, blockers };
}

/** Call from instrumentation on production boot. Throws if insecure. */
export function assertCommunicationsProductionReady() {
  const result = validateCommunicationsEnvironment();
  if (!result.production) return result;
  if (!result.ok) {
    throw new Error(
      `Communications production config invalid:\n- ${result.blockers.join("\n- ")}`,
    );
  }
  return result;
}
