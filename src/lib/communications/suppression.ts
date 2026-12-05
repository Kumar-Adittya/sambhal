import { sqlOne } from "@/lib/db";

/** True when the address is on the account's channel suppression list. */
export async function isAddressSuppressed(
  accountId: string,
  channel: string,
  address: string,
) {
  if (!address.trim()) return false;
  const row = await sqlOne<{ id: string }>(
    `select id from suppression_list
     where account_id = $1 and channel = $2 and lower(address) = lower($3)
     limit 1`,
    [accountId, channel, address],
  );
  return Boolean(row);
}

/** WhatsApp STOP / opt-out table check. */
export async function isWhatsAppOptedOut(accountId: string, phone: string) {
  const waId = phone.replace(/\D/g, "").slice(-12);
  if (!waId) return false;
  const row = await sqlOne<{ wa_id: string }>(
    `select wa_id from wa_opt_outs where account_id = $1 and wa_id = $2`,
    [accountId, waId],
  );
  return Boolean(row);
}
