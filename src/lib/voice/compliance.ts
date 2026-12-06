import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { normalizeVoicePhone, isValidDialablePhone } from "@/lib/voice/phone";
import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import { voiceCallingHoursDefault } from "@/lib/voice/env";

export type ComplianceDenialReason =
  | "invalid_phone"
  | "no_consent"
  | "suppressed"
  | "outside_hours"
  | "frequency_cap"
  | "dnd_flag"
  | "duplicate";

export type ComplianceResult =
  | { eligible: true; phoneNormalized: string }
  | { eligible: false; reason: ComplianceDenialReason; detail?: string };

function parseHm(hm: string): number {
  const [h, m] = hm.split(":").map((x) => Number(x));
  return (h || 0) * 60 + (m || 0);
}

/** Calling hours in campaign timezone (approx via Intl offset when possible). */
export function isWithinCallingHours(input: {
  now?: Date;
  timezone?: string;
  hours?: { start?: string; end?: string; days?: number[] };
}): boolean {
  const hours = input.hours || voiceCallingHoursDefault();
  const start = parseHm(hours.start || "09:00");
  const end = parseHm(hours.end || "19:00");
  const days = hours.days?.length ? hours.days : [1, 2, 3, 4, 5, 6];
  const now = input.now || new Date();
  const tz = input.timezone || "Asia/Kolkata";
  let weekday: number;
  let minutes: number;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const wd = parts.find((p) => p.type === "weekday")?.value || "";
    const map: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    weekday = map[wd] ?? now.getDay();
    const hour = Number(parts.find((p) => p.type === "hour")?.value || 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
    minutes = hour * 60 + minute;
  } catch {
    weekday = now.getDay();
    minutes = now.getHours() * 60 + now.getMinutes();
  }
  if (!days.includes(weekday)) return false;
  if (start <= end) return minutes >= start && minutes <= end;
  return minutes >= start || minutes <= end;
}

export async function isPhoneSuppressed(accountId: string, phoneNormalized: string) {
  await ensureSeeded();
  const row = await sqlOne<{ id: string }>(
    `select id from suppression_list
     where account_id = $1 and channel = 'call' and address = $2
     limit 1`,
    [accountId, phoneNormalized],
  );
  if (row) return true;
  // Also honor SMS suppression on same MSISDN for cross-channel opt-out.
  const sms = await sqlOne<{ id: string }>(
    `select id from suppression_list
     where account_id = $1 and channel = 'sms' and address in ($2, $3)
     limit 1`,
    [accountId, phoneNormalized, phoneNormalized.replace(/^91/, "")],
  );
  return Boolean(sms);
}

export async function hasPhoneConsent(input: {
  accountId: string;
  leadId?: string | null;
  phone: string;
}) {
  const viaChannel = await hasPromotionalChannelConsent({
    accountId: input.accountId,
    channel: "call",
    leadId: input.leadId,
    phone: input.phone,
  });
  if (viaChannel) return true;
  await ensureSeeded();
  const voice = await sqlOne<{ granted: boolean }>(
    `select granted from voice_consent_records
     where account_id = $1 and phone = $2
     order by created_at desc
     limit 1`,
    [input.accountId, input.phone],
  );
  return voice?.granted === true;
}

export async function exceedsFrequencyCap(input: {
  accountId: string;
  phoneNormalized: string;
  maxPerDay?: number;
}) {
  const cap = input.maxPerDay ?? 3;
  await ensureSeeded();
  const row = await sqlOne<{ c: number }>(
    `select count(*)::int as c from voice_calls
     where account_id = $1
       and to_masked like ('%' || right($2, 4))
       and created_at >= date_trunc('day', now() at time zone 'Asia/Kolkata')
       and status not in ('CANCELLED', 'FAILED')`,
    [input.accountId, input.phoneNormalized],
  );
  // Prefer recipient-level count when available
  const recip = await sqlOne<{ c: number }>(
    `select count(*)::int as c from voice_campaign_recipients r
     join voice_calls c on c.recipient_id = r.id
     where r.account_id = $1 and r.phone_normalized = $2
       and c.created_at >= now() - interval '24 hours'`,
    [input.accountId, input.phoneNormalized],
  );
  return (recip?.c ?? row?.c ?? 0) >= cap;
}

/**
 * Full pre-dial compliance gate. Never bypasses DND/consent.
 * External TRAI DND registry sync is stubbed: treat local suppression + consent only.
 */
export async function assertRecipientEligible(input: {
  accountId: string;
  phone: string;
  leadId?: string | null;
  timezone?: string;
  callingHours?: { start?: string; end?: string; days?: number[] };
  skipHoursCheck?: boolean;
  maxPerDay?: number;
}): Promise<ComplianceResult> {
  const phoneNormalized = normalizeVoicePhone(input.phone);
  if (!phoneNormalized || !isValidDialablePhone(input.phone)) {
    return { eligible: false, reason: "invalid_phone" };
  }

  const consent = await hasPhoneConsent({
    accountId: input.accountId,
    leadId: input.leadId,
    phone: phoneNormalized,
  });
  if (!consent) {
    return { eligible: false, reason: "no_consent" };
  }

  if (await isPhoneSuppressed(input.accountId, phoneNormalized)) {
    return { eligible: false, reason: "suppressed", detail: "suppression_list_or_cross_channel" };
  }

  if (
    !input.skipHoursCheck &&
    !isWithinCallingHours({
      timezone: input.timezone,
      hours: input.callingHours,
    })
  ) {
    return { eligible: false, reason: "outside_hours" };
  }

  if (
    await exceedsFrequencyCap({
      accountId: input.accountId,
      phoneNormalized,
      maxPerDay: input.maxPerDay,
    })
  ) {
    return { eligible: false, reason: "frequency_cap" };
  }

  return { eligible: true, phoneNormalized };
}

export async function recordVoiceConsent(input: {
  accountId: string;
  phone: string;
  granted: boolean;
  leadId?: string | null;
  source?: string;
  lawfulBasis?: string;
  evidence?: Record<string, unknown>;
}) {
  await ensureSeeded();
  const phone = normalizeVoicePhone(input.phone);
  if (!phone) throw new Error("invalid_phone");
  await sql(
    `insert into voice_consent_records
      (account_id, lead_id, phone, lawful_basis, source, granted, evidence)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      input.accountId,
      input.leadId || null,
      phone,
      input.lawfulBasis || "consent",
      input.source || "manual",
      input.granted,
      JSON.stringify(input.evidence || {}),
    ],
  );
  if (input.leadId) {
    await sql(`update leads set phone_consent = $3 where account_id = $1 and id = $2`, [
      input.accountId,
      input.leadId,
      input.granted,
    ]);
  }
  await sql(
    `insert into communication_preferences (account_id, mobile, phone_opt_in)
     values ($1, $2, $3)
     on conflict (account_id, mobile) do update set phone_opt_in = excluded.phone_opt_in`,
    [input.accountId, phone, input.granted],
  ).catch(async () => {
    // unique key may be (account_id, mobile) — if conflict target differs, upsert softly
    await sql(
      `update communication_preferences set phone_opt_in = $3
       where account_id = $1 and mobile = $2`,
      [input.accountId, phone, input.granted],
    );
  });
}
