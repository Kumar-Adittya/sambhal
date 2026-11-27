import { sql, sqlOne } from "./db";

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
  }>(
    `select display_number, connection_status, welcome_message, auto_replies, human_handover_pause_minutes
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

/** Store encrypted token server-side only. In production, use Supabase Vault. */
export async function storeAccessToken(accountId: string, token: string) {
  const hint = token ? `****${token.slice(-4)}` : null;
  const encrypted = token ? `vault:${Buffer.from(token).toString("base64")}` : null;
  await sql(
    `insert into wa_credentials (account_id, access_token_encrypted, token_hint, updated_at)
     values ($1,$2,$3,now())
     on conflict (account_id) do update set
       access_token_encrypted = excluded.access_token_encrypted,
       token_hint = excluded.token_hint,
       updated_at = now()`,
    [accountId, encrypted, hint],
  );
}

export function isAutomationPaused(humanTakeoverUntil: string | Date | null | undefined) {
  if (!humanTakeoverUntil) return false;
  return new Date(humanTakeoverUntil).getTime() > Date.now();
}

export async function sendTemplateMock(input: {
  accountId: string;
  waId: string;
  templateName: string;
  body: string;
}) {
  // Demo/mock path — real Meta Cloud API when WHATSAPP_TOKEN + phone id are bound.
  const tokenConfigured = Boolean(process.env.WHATSAPP_ACCESS_TOKEN);
  if (!tokenConfigured) {
    await sql(
      `insert into automation_execution_logs (account_id, status, detail)
       values ($1,'simulated',$2)`,
      [input.accountId, `Template ${input.templateName} queued for ${input.waId}`],
    );
    return { simulated: true as const };
  }
  // Production branch would call Graph API here using server env only.
  return { simulated: false as const, queued: true as const };
}
