import { communicationsProviderMode } from "@/lib/communications/env";

export type ProviderName = "msg91" | "ses" | "meta_whatsapp";

export type ProviderSendResult = {
  ok: boolean;
  simulated: boolean;
  status: "accepted" | "failed" | "reconcile";
  provider: ProviderName;
  providerMessageId?: string;
  error?: string;
  permanent?: boolean;
};

export type SendMessageRequest = {
  to: string;
  body: string;
  subject?: string;
  html?: string;
  idempotencyKey: string;
};

function forcedMock() {
  return communicationsProviderMode() === "mock";
}

function liveMode() {
  return communicationsProviderMode() === "live";
}

function mockAccept(provider: ProviderName, idempotencyKey: string): ProviderSendResult {
  return {
    ok: true,
    simulated: true,
    status: "accepted",
    provider,
    providerMessageId: `mock_${provider}_${idempotencyKey}`,
  };
}

function missingCreds(provider: ProviderName, error: string): ProviderSendResult {
  if (liveMode()) {
    return {
      ok: false,
      simulated: false,
      status: "failed",
      provider,
      error,
      permanent: true,
    };
  }
  // Development without credentials stays mock; production validation forbids this host mode.
  return mockAccept(provider, error);
}

export function channelVerificationStatus() {
  const smsReady = Boolean(
    process.env.MSG91_AUTH_KEY?.trim() &&
      process.env.MSG91_SENDER_ID?.trim() &&
      process.env.MSG91_TEMPLATE_ID?.trim(),
  );
  const sesReady = Boolean(
    process.env.SES_FROM_EMAIL?.trim() &&
      process.env.AWS_REGION?.trim() &&
      (process.env.AWS_ACCESS_KEY_ID?.trim() || process.env.AWS_PROFILE?.trim()),
  );
  return {
    sms: {
      development: "mock_adapter",
      live: smsReady ? "configured_not_verified" : "blocked",
    },
    email: {
      development: "ses_adapter",
      live: sesReady ? "configured_not_verified" : "blocked",
      live_reason: sesReady
        ? "SES client is wired. Live verification still required against a verified identity."
        : "SES_FROM_EMAIL / AWS credentials required for live email.",
    },
    whatsapp: {
      development: "existing_cloud_api",
      live: "blocked" as const,
      live_reason:
        "Each dealer must connect their own WhatsApp Business account. Embedded Signup live verification is external.",
    },
  };
}

export async function checkMsg91Health(): Promise<{ ok: boolean; detail: string }> {
  const key = process.env.MSG91_AUTH_KEY?.trim();
  const sender = process.env.MSG91_SENDER_ID?.trim();
  const templateId = process.env.MSG91_TEMPLATE_ID?.trim();
  if (!key || !sender || !templateId) {
    return { ok: false, detail: "msg91_credentials_incomplete" };
  }
  return { ok: true, detail: "credentials_present" };
}

export async function checkSesHealth(): Promise<{ ok: boolean; detail: string }> {
  const from = process.env.SES_FROM_EMAIL?.trim();
  if (!from) return { ok: false, detail: "ses_from_missing" };
  try {
    const { SESClient, GetSendQuotaCommand } = await import("@aws-sdk/client-ses");
    const client = new SESClient({
      region: process.env.AWS_REGION?.trim() || "ap-south-1",
    });
    await client.send(new GetSendQuotaCommand({}));
    return { ok: true, detail: "ses_reachable" };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "ses_health_failed";
    return { ok: false, detail: msg.slice(0, 120) };
  }
}

export async function sendSmsMessage(input: SendMessageRequest): Promise<ProviderSendResult> {
  const key = process.env.MSG91_AUTH_KEY?.trim();
  const sender = process.env.MSG91_SENDER_ID?.trim();
  const templateId = process.env.MSG91_TEMPLATE_ID?.trim();
  if (forcedMock()) return mockAccept("msg91", input.idempotencyKey);
  if (!key || !sender) {
    return missingCreds("msg91", "msg91_credentials_missing");
  }
  if (!templateId) {
    return {
      ok: false,
      simulated: false,
      status: "failed",
      provider: "msg91",
      error: "msg91_dlt_template_required",
      permanent: true,
    };
  }
  try {
    const response = await fetch("https://control.msg91.com/api/v5/flow/", {
      method: "POST",
      headers: {
        authkey: key,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        template_id: templateId,
        short_url: "0",
        sender,
        recipients: [
          {
            mobiles: input.to.replace(/\D/g, ""),
            var1: input.body,
          },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const permanent = response.status >= 400 && response.status < 500 && response.status !== 429;
      return {
        ok: false,
        simulated: false,
        status: "failed",
        provider: "msg91",
        error: `msg91_${response.status}`,
        permanent,
      };
    }
    const data = (await response.json().catch(() => ({}))) as {
      message?: string;
      request_id?: string;
    };
    return {
      ok: true,
      simulated: false,
      status: "accepted",
      provider: "msg91",
      providerMessageId: String(data.request_id || data.message || input.idempotencyKey),
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return {
        ok: false,
        simulated: false,
        status: "reconcile",
        provider: "msg91",
        error: "msg91_timeout",
      };
    }
    return {
      ok: false,
      simulated: false,
      status: "reconcile",
      provider: "msg91",
      error: "msg91_network",
    };
  }
}

export async function sendEmailMessage(input: SendMessageRequest): Promise<ProviderSendResult> {
  if (forcedMock()) return mockAccept("ses", input.idempotencyKey);
  const from = process.env.SES_FROM_EMAIL?.trim();
  if (!from) {
    return missingCreds("ses", "ses_from_missing");
  }
  try {
    const { SESClient, SendEmailCommand } = await import("@aws-sdk/client-ses");
    const client = new SESClient({
      region: process.env.AWS_REGION?.trim() || "ap-south-1",
    });
    const textBody = input.body;
    const htmlBody = input.html || `<pre style="font-family:sans-serif">${escapeHtml(textBody)}</pre>`;
    const response = await client.send(
      new SendEmailCommand({
        Source: from,
        Destination: { ToAddresses: [input.to] },
        Message: {
          Subject: { Data: input.subject || "Message", Charset: "UTF-8" },
          Body: {
            Text: { Data: textBody, Charset: "UTF-8" },
            Html: { Data: htmlBody, Charset: "UTF-8" },
          },
        },
      }),
    );
    const messageId = response.MessageId;
    if (!messageId) {
      return {
        ok: false,
        simulated: false,
        status: "failed",
        provider: "ses",
        error: "ses_no_message_id",
        permanent: false,
      };
    }
    return {
      ok: true,
      simulated: false,
      status: "accepted",
      provider: "ses",
      providerMessageId: messageId,
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    const message = error instanceof Error ? error.message : "ses_error";
    if (name === "TimeoutError" || name === "AbortError" || /timeout/i.test(message)) {
      return {
        ok: false,
        simulated: false,
        status: "reconcile",
        provider: "ses",
        error: "ses_timeout",
      };
    }
    const permanent = /MessageRejected|MailFromDomainNotVerified|ConfigurationSetDoesNotExist/i.test(
      message,
    );
    return {
      ok: false,
      simulated: false,
      status: "failed",
      provider: "ses",
      error: message.slice(0, 160),
      permanent,
    };
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
