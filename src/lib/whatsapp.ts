import { sql, sqlOne } from "./db";
import {
  getWaCredentialPublicStatus,
  saveWaCloudConfig,
  sendWhatsAppText,
} from "@/lib/whatsapp/cloud-api";

/**
 * Server-only WhatsApp helpers.
 * Access tokens are never returned to the client.
 */
export async function getWhatsAppConnection(accountId: string) {
  return sqlOne<{
    display_number: string | null;
    connection_status: string;
    welcome_message: string | null;
    auto_replies: boolean;
    human_handover_pause_minutes: number;
    mode: string | null;
    token_expires_at: string | null;
    last_connection_test_ok: boolean | null;
  }>(
    `select display_number, connection_status, welcome_message, auto_replies,
            human_handover_pause_minutes, mode, token_expires_at, last_connection_test_ok
     from account_wa where account_id = $1`,
    [accountId],
  );
}

export async function getAccessTokenHint(accountId: string) {
  return sqlOne<{ token_hint: string | null }>(
    `select token_hint from wa_credentials where account_id = $1`,
    [accountId],
  );
}

/** Store encrypted token server-side only (AES via portal crypto). */
export async function storeAccessToken(accountId: string, token: string) {
  await saveWaCloudConfig({
    accountId,
    accessToken: token,
    mode: "live",
  });
}

export function isAutomationPaused(humanTakeoverUntil: string | Date | null | undefined) {
  if (!humanTakeoverUntil) return false;
  return new Date(humanTakeoverUntil).getTime() > Date.now();
}

/**
 * Template send — demo simulates locally; live uses Cloud API when connected.
 * Never reports delivered without Meta acceptance.
 */
export async function sendTemplateMock(input: {
  accountId: string;
  waId: string;
  templateName: string;
  body: string;
}) {
  const result = await sendWhatsAppText({
    accountId: input.accountId,
    toWaId: input.waId,
    body: input.body,
    templateName: input.templateName,
  });
  if (result.ok && result.simulated) {
    return { simulated: true as const, delivery_status: result.delivery_status };
  }
  if (result.ok) {
    return {
      simulated: false as const,
      queued: true as const,
      delivery_status: result.delivery_status,
      provider_message_id: result.provider_message_id,
    };
  }
  await sql(
    `insert into automation_execution_logs (account_id, status, detail)
     values ($1,'failed',$2)`,
    [input.accountId, `Template ${input.templateName} failed: ${result.error}`],
  );
  return { simulated: false as const, failed: true as const, error: result.error };
}

export { getWaCredentialPublicStatus, sendWhatsAppText };
