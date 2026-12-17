import { sql, sqlOne } from "@/lib/db";
import { asPaise } from "@/lib/communications/money";
import { releaseWallet } from "@/lib/communications/wallet";

const DELIVERY_RANK: Record<string, number> = {
  reserved: 0,
  calling: 0,
  accepted: 1,
  delivered: 2,
  read: 3,
};

export function mapProviderStatus(status: string) {
  const value = status.trim().toLowerCase();
  if (value === "delivered" || value === "delivery") return "delivered";
  if (value === "read") return "read";
  if (value === "failed" || value === "undelivered" || value === "rejected") return "failed";
  if (value === "bounce" || value === "bounced") return "bounced";
  if (value === "complaint" || value === "complained") return "complained";
  if (value === "open" || value === "opened") return "open";
  if (value === "click" || value === "clicked") return "click";
  return null;
}

export async function applyProviderEvent(input: {
  provider: string;
  externalEventId: string;
  providerMessageId: string;
  status: string;
  accountId?: string;
  payload?: Record<string, unknown>;
}) {
  const mapped = mapProviderStatus(input.status);
  const inserted = await sqlOne<{ id: string }>(
    `insert into message_events (provider, external_event_id, event_status, payload)
     values ($1, $2, $3, $4::jsonb)
     on conflict (provider, external_event_id) do nothing
     returning id`,
    [input.provider, input.externalEventId, mapped, JSON.stringify(input.payload || {})],
  );
  if (!inserted) return { duplicate: true as const };

  const message = await sqlOne<{
    id: string;
    account_id: string;
    campaign_id: string;
    status: string;
    cost_paise: number;
    channel: string;
    email: string | null;
    phone: string | null;
  }>(
    `select m.id, m.account_id, m.campaign_id, m.status, m.cost_paise, m.channel, a.email, a.phone
     from campaign_messages m
     left join campaign_audience a on a.id = m.audience_id
     where m.provider = $1 and m.provider_message_id = $2
       and ($3::uuid is null or m.account_id = $3::uuid)
     limit 1`,
    [input.provider, input.providerMessageId, input.accountId ?? null],
  );

  if (!message) return { duplicate: false as const, matched: false as const };

  await sql(
    `update message_events set account_id = $2, message_id = $3 where id = $1`,
    [inserted.id, message.account_id, message.id],
  );

  if (mapped === "open") {
    await sql(
      `update campaign_messages set open_count = open_count + 1, updated_at = now() where id = $1`,
      [message.id],
    );
    return { duplicate: false as const, applied: "open" as const };
  }
  if (mapped === "click") {
    await sql(
      `update campaign_messages set click_count = click_count + 1, updated_at = now() where id = $1`,
      [message.id],
    );
    return { duplicate: false as const, applied: "click" as const };
  }

  if (mapped === "failed" || mapped === "bounced" || mapped === "complained") {
    const cost = asPaise(message.cost_paise);
    if (["accepted", "delivered", "read"].includes(message.status) && cost > 0) {
      await releaseWallet({
        accountId: message.account_id,
        amountPaise: cost,
        // One refund per message, however many failed/bounced events arrive.
        idempotencyKey: `release:${message.id}:provider_failure`,
        campaignId: message.campaign_id,
        reason: `provider_${mapped}`,
      });
    }
    await sql(
      `update campaign_messages
       set status = $2, error_detail = $3, updated_at = now()
       where id = $1`,
      [message.id, mapped, mapped],
    );
    if (mapped === "bounced" || mapped === "complained") {
      const address = message.channel === "email" ? message.email : message.phone;
      if (address) {
        await sql(
          `insert into suppression_list (account_id, channel, address, reason)
           values ($1, $2, $3, $4)
           on conflict (account_id, channel, address) do nothing`,
          [message.account_id, message.channel, address, mapped],
        );
      }
    }
    await sql(
      `update marketing_campaigns set actual_cost_paise = (
         select coalesce(-sum(amount_paise), 0) from wallet_transactions
         where campaign_id = marketing_campaigns.id and type in ('reserve', 'release')
       ) where id = $1`,
      [message.campaign_id],
    );
    return { duplicate: false as const, applied: mapped };
  }

  if (mapped === "delivered" || mapped === "read") {
    const current = DELIVERY_RANK[message.status] ?? 0;
    const next = DELIVERY_RANK[mapped] ?? 0;
    if (next > current) {
      await sql(
        `update campaign_messages set status = $2, updated_at = now() where id = $1`,
        [message.id, mapped],
      );
    }
    return { duplicate: false as const, applied: mapped };
  }

  return { duplicate: false as const, ignored: true as const };
}
