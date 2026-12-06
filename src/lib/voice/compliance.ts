import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { normalizeVoicePhone, isValidDialablePhone, phoneFingerprint } from "@/lib/voice/phone";
import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import { voiceCallingHoursDefault, voiceDndEnforcement } from "@/lib/voice/env";

export type ComplianceDenialReason =
  | "invalid_phone"
  | "no_consent"
  | "consent_revoked"
  | "suppressed"
  | "outside_hours"
  | "frequency_cap"
  | "dnd_flag"
  | "dnd_unavailable"
  | "duplicate"
  | "compliance_error";

export type ComplianceResult =
  | {
      eligible: true;
      phoneNormalized: string;
      consentSource: string;
      decisionId?: string;
    }
  | {
      eligible: false;
      reason: ComplianceDenialReason;
      detail?: string;
      consentSource?: string;
      decisionId?: string;
    };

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
  const row = await sqlOne<{ id: string; reason: string | null }>(
    `select id, reason from suppression_list
     where account_id = $1 and channel = 'call' and address = $2
     limit 1`,
    [accountId, phoneNormalized],
  );
  if (row) {
    return { suppressed: true as const, reason: row.reason || "call_suppression" };
  }
  const tenDigit = phoneNormalized.replace(/^91/, "");
  const sms = await sqlOne<{ id: string; reason: string | null }>(
    `select id, reason from suppression_list
     where account_id = $1 and channel = 'sms' and address in ($2, $3)
     limit 1`,
    [accountId, phoneNormalized, tenDigit],
  );
  if (sms) {
    return { suppressed: true as const, reason: sms.reason || "sms_cross_channel" };
  }
  return { suppressed: false as const };
}

export async function resolvePhoneConsent(input: {
  accountId: string;
  leadId?: string | null;
  phone: string;
}): Promise<{ granted: boolean; source: string; revoked: boolean }> {
  await ensureSeeded();
  // Latest explicit voice consent ledger wins (including revocation).
  const voice = await sqlOne<{ granted: boolean; source: string }>(
    `select granted, source from voice_consent_records
     where account_id = $1 and phone = $2
     order by created_at desc
     limit 1`,
    [input.accountId, input.phone],
  );
  if (voice) {
    if (voice.granted === false) {
      return { granted: false, source: `voice_consent_records:${voice.source}`, revoked: true };
    }
    return { granted: true, source: `voice_consent_records:${voice.source}`, revoked: false };
  }

  if (input.leadId) {
    const lead = await sqlOne<{ phone_consent: boolean | null }>(
      `select phone_consent from leads where account_id = $1 and id = $2`,
      [input.accountId, input.leadId],
    );
    if (lead?.phone_consent === false) {
      return { granted: false, source: "leads.phone_consent", revoked: true };
    }
    if (lead?.phone_consent === true) {
      return { granted: true, source: "leads.phone_consent", revoked: false };
    }
  }

  const pref = await sqlOne<{ phone_opt_in: boolean }>(
    `select phone_opt_in from communication_preferences
     where account_id = $1 and mobile = $2`,
    [input.accountId, input.phone],
  );
  if (pref?.phone_opt_in === true) {
    return { granted: true, source: "communication_preferences.phone_opt_in", revoked: false };
  }

  // Fallback to shared promotional helper (same columns).
  const via = await hasPromotionalChannelConsent({
    accountId: input.accountId,
    channel: "call",
    leadId: input.leadId,
    phone: input.phone,
  });
  return {
    granted: via,
    source: via ? "promotional_channel_consent" : "none",
    revoked: false,
  };
}

export async function hasPhoneConsent(input: {
  accountId: string;
  leadId?: string | null;
  phone: string;
}) {
  const resolved = await resolvePhoneConsent(input);
  return resolved.granted;
}

export async function exceedsFrequencyCap(input: {
  accountId: string;
  phoneNormalized: string;
  maxPerDay?: number;
}) {
  const cap = input.maxPerDay ?? 3;
  await ensureSeeded();
  const fp = phoneFingerprint(input.phoneNormalized);
  const byFp = await sqlOne<{ c: number }>(
    `select count(*)::int as c from voice_calls
     where account_id = $1 and phone_fingerprint = $2
       and created_at >= now() - interval '24 hours'
       and status not in ('CANCELLED')`,
    [input.accountId, fp],
  );
  const recip = await sqlOne<{ c: number }>(
    `select count(*)::int as c from voice_campaign_recipients r
     join voice_calls c on c.recipient_id = r.id
     where r.account_id = $1 and r.phone_normalized = $2
       and c.created_at >= now() - interval '24 hours'`,
    [input.accountId, input.phoneNormalized],
  );
  return Math.max(byFp?.c ?? 0, recip?.c ?? 0) >= cap;
}

/**
 * Provider/authorized DND check.
 * Local suppression with reason containing 'dnd' counts as DND hit.
 * When enforcement=required and no approved DND verifier is configured → deny.
 */
export async function checkDndCompliance(input: {
  accountId: string;
  phoneNormalized: string;
  suppressionReason?: string | null;
}): Promise<{ ok: true } | { ok: false; reason: ComplianceDenialReason; detail: string }> {
  const mode = voiceDndEnforcement();
  const reason = (input.suppressionReason || "").toLowerCase();
  if (reason.includes("dnd")) {
    return { ok: false, reason: "dnd_flag", detail: "suppression_list_dnd" };
  }

  if (mode === "local") return { ok: true };

  const verifier = await sqlOne<{ public_config: Record<string, unknown> }>(
    `select public_config from voice_provider_credentials
     where (account_id = $1 or account_id is null)
       and status in ('configured','verified')
       and coalesce(public_config->>'dnd_verifier','') <> ''
     order by case when account_id = $1 then 0 else 1 end
     limit 1`,
    [input.accountId],
  );

  if (!verifier) {
    if (mode === "required") {
      return {
        ok: false,
        reason: "dnd_unavailable",
        detail: "VOICE_DND_ENFORCEMENT=required but no approved DND verifier configured",
      };
    }
    // provider mode without verifier: still allow local-only, record in checks
    return { ok: true };
  }

  // Verifier configured: without a live authorized DND API we fail closed when required,
  // and for provider mode we treat missing remote result as unavailable.
  const remoteReady = String(verifier.public_config?.dnd_remote_ready || "") === "true";
  if (!remoteReady) {
    if (mode === "required" || mode === "provider") {
      return {
        ok: false,
        reason: "dnd_unavailable",
        detail: "DND verifier configured but remote check not ready/authorized",
      };
    }
  }
  return { ok: true };
}

export async function recordComplianceDecision(input: {
  accountId: string;
  campaignId?: string | null;
  recipientId?: string | null;
  leadId?: string | null;
  phoneNormalized: string;
  eligible: boolean;
  reason?: string | null;
  consentSource?: string | null;
  checks: Record<string, unknown>;
  detail?: Record<string, unknown>;
}) {
  await ensureSeeded();
  const row = await sqlOne<{ id: string }>(
    `insert into voice_compliance_decisions
      (account_id, campaign_id, recipient_id, lead_id, phone_fingerprint,
       eligible, reason, detail, consent_source, checks)
     values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10::jsonb)
     returning id`,
    [
      input.accountId,
      input.campaignId || null,
      input.recipientId || null,
      input.leadId || null,
      phoneFingerprint(input.phoneNormalized),
      input.eligible,
      input.reason || null,
      JSON.stringify(input.detail || {}),
      input.consentSource || null,
      JSON.stringify(input.checks),
    ],
  ).catch(() => null);
  return row?.id;
}

/**
 * Full pre-dial compliance gate. Never bypasses DND/consent.
 * Fail closed when required compliance verification is unavailable.
 */
export async function assertRecipientEligible(input: {
  accountId: string;
  phone: string;
  leadId?: string | null;
  campaignId?: string | null;
  recipientId?: string | null;
  timezone?: string;
  callingHours?: { start?: string; end?: string; days?: number[] };
  skipHoursCheck?: boolean;
  maxPerDay?: number;
}): Promise<ComplianceResult> {
  const checks: Record<string, unknown> = {
    dnd_enforcement: voiceDndEnforcement(),
  };

  try {
    const phoneNormalized = normalizeVoicePhone(input.phone);
    if (!phoneNormalized || !isValidDialablePhone(input.phone)) {
      const decisionId = await recordComplianceDecision({
        accountId: input.accountId,
        campaignId: input.campaignId,
        recipientId: input.recipientId,
        leadId: input.leadId,
        phoneNormalized: input.phone || "invalid",
        eligible: false,
        reason: "invalid_phone",
        checks,
      });
      return { eligible: false, reason: "invalid_phone", decisionId };
    }

    const consent = await resolvePhoneConsent({
      accountId: input.accountId,
      leadId: input.leadId,
      phone: phoneNormalized,
    });
    checks.consent = consent;
    if (!consent.granted) {
      const reason: ComplianceDenialReason = consent.revoked ? "consent_revoked" : "no_consent";
      const decisionId = await recordComplianceDecision({
        accountId: input.accountId,
        campaignId: input.campaignId,
        recipientId: input.recipientId,
        leadId: input.leadId,
        phoneNormalized,
        eligible: false,
        reason,
        consentSource: consent.source,
        checks,
      });
      return { eligible: false, reason, consentSource: consent.source, decisionId };
    }

    const suppression = await isPhoneSuppressed(input.accountId, phoneNormalized);
    checks.suppression = suppression;
    if (suppression.suppressed) {
      const dnd = await checkDndCompliance({
        accountId: input.accountId,
        phoneNormalized,
        suppressionReason: suppression.reason,
      });
      const reason: ComplianceDenialReason = dnd.ok === false && dnd.reason === "dnd_flag"
        ? "dnd_flag"
        : "suppressed";
      const decisionId = await recordComplianceDecision({
        accountId: input.accountId,
        campaignId: input.campaignId,
        recipientId: input.recipientId,
        leadId: input.leadId,
        phoneNormalized,
        eligible: false,
        reason,
        consentSource: consent.source,
        checks,
        detail: { suppression },
      });
      return {
        eligible: false,
        reason,
        detail: suppression.reason,
        consentSource: consent.source,
        decisionId,
      };
    }

    const dnd = await checkDndCompliance({
      accountId: input.accountId,
      phoneNormalized,
    });
    checks.dnd = dnd;
    if (!dnd.ok) {
      const decisionId = await recordComplianceDecision({
        accountId: input.accountId,
        campaignId: input.campaignId,
        recipientId: input.recipientId,
        leadId: input.leadId,
        phoneNormalized,
        eligible: false,
        reason: dnd.reason,
        consentSource: consent.source,
        checks,
        detail: { detail: dnd.detail },
      });
      return {
        eligible: false,
        reason: dnd.reason,
        detail: dnd.detail,
        consentSource: consent.source,
        decisionId,
      };
    }

    if (
      !input.skipHoursCheck &&
      !isWithinCallingHours({
        timezone: input.timezone,
        hours: input.callingHours,
      })
    ) {
      const decisionId = await recordComplianceDecision({
        accountId: input.accountId,
        campaignId: input.campaignId,
        recipientId: input.recipientId,
        leadId: input.leadId,
        phoneNormalized,
        eligible: false,
        reason: "outside_hours",
        consentSource: consent.source,
        checks,
      });
      return {
        eligible: false,
        reason: "outside_hours",
        consentSource: consent.source,
        decisionId,
      };
    }

    if (
      await exceedsFrequencyCap({
        accountId: input.accountId,
        phoneNormalized,
        maxPerDay: input.maxPerDay,
      })
    ) {
      const decisionId = await recordComplianceDecision({
        accountId: input.accountId,
        campaignId: input.campaignId,
        recipientId: input.recipientId,
        leadId: input.leadId,
        phoneNormalized,
        eligible: false,
        reason: "frequency_cap",
        consentSource: consent.source,
        checks,
      });
      return {
        eligible: false,
        reason: "frequency_cap",
        consentSource: consent.source,
        decisionId,
      };
    }

    const decisionId = await recordComplianceDecision({
      accountId: input.accountId,
      campaignId: input.campaignId,
      recipientId: input.recipientId,
      leadId: input.leadId,
      phoneNormalized,
      eligible: true,
      consentSource: consent.source,
      checks,
    });
    return {
      eligible: true,
      phoneNormalized,
      consentSource: consent.source,
      decisionId,
    };
  } catch (err) {
    const decisionId = await recordComplianceDecision({
      accountId: input.accountId,
      campaignId: input.campaignId,
      recipientId: input.recipientId,
      leadId: input.leadId,
      phoneNormalized: normalizeVoicePhone(input.phone) || "error",
      eligible: false,
      reason: "compliance_error",
      checks,
      detail: { error: err instanceof Error ? err.message : "unknown" },
    });
    return {
      eligible: false,
      reason: "compliance_error",
      detail: "Compliance verification failed closed",
      decisionId,
    };
  }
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
    await sql(
      `update communication_preferences set phone_opt_in = $3
       where account_id = $1 and mobile = $2`,
      [input.accountId, phone, input.granted],
    );
  });
}

export async function addCallSuppression(input: {
  accountId: string;
  phone: string;
  reason: string;
}) {
  await ensureSeeded();
  const phone = normalizeVoicePhone(input.phone);
  if (!phone) throw new Error("invalid_phone");
  await sql(
    `insert into suppression_list (account_id, channel, address, reason)
     values ($1, 'call', $2, $3)
     on conflict (account_id, channel, address) do update set reason = excluded.reason`,
    [input.accountId, phone, input.reason],
  );
}
