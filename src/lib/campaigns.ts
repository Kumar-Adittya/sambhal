export type CampaignChannel = "whatsapp" | "email" | "sms";

export const CAMPAIGN_CHANNELS: {
  id: CampaignChannel;
  label: string;
  needsPhone: boolean;
  needsEmail: boolean;
  needsSubject: boolean;
  placeholders: string;
}[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    needsPhone: true,
    needsEmail: false,
    needsSubject: false,
    placeholders: "{{name}}, {{business}}, {{city}}, {{listing}}",
  },
  {
    id: "email",
    label: "Email",
    needsPhone: false,
    needsEmail: true,
    needsSubject: true,
    placeholders: "{{name}}, {{business}}, {{city}}, {{listing}}",
  },
  {
    id: "sms",
    label: "SMS",
    needsPhone: true,
    needsEmail: false,
    needsSubject: false,
    placeholders: "{{name}}, {{business}}",
  },
];

export type AudienceRow = {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  lead_id?: string | null;
};

export const AUDIENCE_CSV_TEMPLATE = [
  "name,phone,email",
  "Riya Sharma,9876543210,riya@example.com",
  "Amit Patel,9123456780,amit@example.com",
].join("\n");

export function normalizePhone(value: string | null | undefined) {
  if (!value) return "";
  return String(value).replace(/[^\d+]/g, "").trim();
}

export function normalizeEmail(value: string | null | undefined) {
  if (!value) return "";
  return String(value).trim().toLowerCase();
}

export function parseAudienceCsv(raw: string): AudienceRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const header = lines[0].toLowerCase();
  const hasHeader =
    header.includes("name") || header.includes("phone") || header.includes("email") || header.includes("mobile");
  const rows = hasHeader ? lines.slice(1) : lines;

  return rows
    .map((line) => {
      const parts = line.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
      if (hasHeader) {
        const cols = header.split(",").map((c) => c.trim());
        const get = (keys: string[]) => {
          const idx = cols.findIndex((c) => keys.some((k) => c.includes(k)));
          return idx >= 0 ? parts[idx] || "" : "";
        };
        return {
          name: get(["name", "customer"]) || undefined,
          phone: normalizePhone(get(["phone", "mobile", "whatsapp"])) || undefined,
          email: normalizeEmail(get(["email", "mail"])) || undefined,
        };
      }
      // name,phone,email or phone only
      if (parts.length === 1) {
        const v = parts[0];
        if (v.includes("@")) return { email: normalizeEmail(v) };
        return { phone: normalizePhone(v) };
      }
      return {
        name: parts[0] || undefined,
        phone: normalizePhone(parts[1]) || undefined,
        email: normalizeEmail(parts[2]) || undefined,
      };
    })
    .filter((r) => r.phone || r.email);
}

export function validateAudienceForChannel(
  channel: CampaignChannel,
  rows: AudienceRow[],
): { ok: AudienceRow[]; errors: string[] } {
  const meta = CAMPAIGN_CHANNELS.find((c) => c.id === channel)!;
  const ok: AudienceRow[] = [];
  const errors: string[] = [];

  rows.forEach((row, i) => {
    const phone = normalizePhone(row.phone);
    const email = normalizeEmail(row.email);
    if (meta.needsPhone && !phone) {
      errors.push(`Row ${i + 1}: phone required for ${channel}`);
      return;
    }
    if (meta.needsEmail && !email) {
      errors.push(`Row ${i + 1}: email required for ${channel}`);
      return;
    }
    ok.push({
      name: row.name?.trim() || null,
      phone: phone || null,
      email: email || null,
      lead_id: row.lead_id || null,
    });
  });

  return { ok, errors };
}

export function renderCampaignMessage(
  template: string,
  vars: Record<string, string | null | undefined>,
) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const v = vars[key];
    return v == null || v === "" ? "" : String(v);
  });
}

export function validateCampaignCreate(input: {
  name?: string;
  channel?: string;
  message_body?: string;
  message_subject?: string;
  scheduled_at?: string | null;
  send_now?: boolean;
  audience?: AudienceRow[];
}) {
  const errors: string[] = [];
  const name = String(input.name || "").trim();
  if (!name) errors.push("Campaign name is required");

  const channel = input.channel as CampaignChannel;
  if (!["whatsapp", "email", "sms"].includes(channel)) {
    errors.push("Channel must be WhatsApp, Email, or SMS");
  }

  const body = String(input.message_body || "").trim();
  if (!body) errors.push("Message body is required (pick a template or write one)");

  if (channel === "email" && !String(input.message_subject || "").trim()) {
    errors.push("Email subject is required");
  }

  if (!input.send_now) {
    if (!input.scheduled_at) errors.push("Schedule date/time is required (or choose Send now)");
    else if (Number.isNaN(Date.parse(input.scheduled_at))) {
      errors.push("Schedule date/time is invalid");
    }
  }

  const audience = input.audience || [];
  if (!audience.length) {
    errors.push("Select system customers or import at least one recipient");
  } else if (["whatsapp", "email", "sms"].includes(channel)) {
    const { ok, errors: audErr } = validateAudienceForChannel(channel, audience);
    if (!ok.length) errors.push("No valid recipients for this channel");
    errors.push(...audErr.slice(0, 5));
  }

  return errors;
}
