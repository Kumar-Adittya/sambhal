import { sqlOne } from "@/lib/db";

/**
 * Channel consent for promotional campaign sends.
 * General leads.consent is not enough for SMS, email, or WhatsApp blasts.
 */
export async function hasPromotionalChannelConsent(input: {
  accountId: string;
  channel: "sms" | "email" | "whatsapp" | "call";
  leadId?: string | null;
  phone?: string | null;
  email?: string | null;
}) {
  if (input.channel === "call") {
    if (!input.phone) return false;
    if (input.leadId) {
      const lead = await sqlOne<{ phone_consent: boolean | null }>(
        `select phone_consent from leads where account_id = $1 and id = $2`,
        [input.accountId, input.leadId],
      );
      if (lead?.phone_consent === true) return true;
      if (lead?.phone_consent === false) return false;
    }
    const pref = await sqlOne<{ phone_opt_in: boolean }>(
      `select phone_opt_in from communication_preferences
       where account_id = $1 and mobile = $2`,
      [input.accountId, input.phone],
    );
    return pref?.phone_opt_in === true;
  }

  if (input.channel === "sms") {
    if (!input.phone) return false;
    if (input.leadId) {
      const lead = await sqlOne<{ sms_consent: boolean | null }>(
        `select sms_consent from leads where account_id = $1 and id = $2`,
        [input.accountId, input.leadId],
      );
      if (lead?.sms_consent === true) return true;
    }
    const pref = await sqlOne<{ sms_opt_in: boolean }>(
      `select sms_opt_in from communication_preferences
       where account_id = $1 and mobile = $2`,
      [input.accountId, input.phone],
    );
    return pref?.sms_opt_in === true;
  }

  if (input.channel === "email") {
    if (!input.email) return false;
    if (input.leadId) {
      const lead = await sqlOne<{ email_consent: boolean | null }>(
        `select email_consent from leads where account_id = $1 and id = $2`,
        [input.accountId, input.leadId],
      );
      if (lead?.email_consent === true) return true;
    }
    const pref = await sqlOne<{ email_opt_in: boolean }>(
      `select email_opt_in from communication_preferences
       where account_id = $1 and lower(email) = lower($2)
       limit 1`,
      [input.accountId, input.email],
    );
    return pref?.email_opt_in === true;
  }

  if (!input.phone) return false;
  if (input.leadId) {
    const lead = await sqlOne<{ whatsapp_consent: boolean | null }>(
      `select whatsapp_consent from leads where account_id = $1 and id = $2`,
      [input.accountId, input.leadId],
    );
    if (lead?.whatsapp_consent === true) return true;
    if (lead?.whatsapp_consent === false) return false;
  }
  const pref = await sqlOne<{ whatsapp_opt_in: boolean }>(
    `select whatsapp_opt_in from communication_preferences
     where account_id = $1 and mobile = $2`,
    [input.accountId, input.phone],
  );
  return pref?.whatsapp_opt_in === true;
}
