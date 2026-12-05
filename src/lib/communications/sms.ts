const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM7_EXT = "^{}\\[~]|€";

export type SmsEncoding = "gsm7" | "ucs2";

export function smsSegments(text: string): {
  encoding: SmsEncoding;
  segments: number;
  units: number;
} {
  if (!text) return { encoding: "gsm7", segments: 0, units: 0 };
  let septets = 0;
  for (const ch of text) {
    if (GSM7_EXT.includes(ch)) septets += 2;
    else if (GSM7_BASIC.includes(ch)) septets += 1;
    else {
      const len = [...text].length;
      const segments = len <= 70 ? 1 : Math.ceil(len / 67);
      return { encoding: "ucs2", segments, units: len };
    }
  }
  const segments = septets <= 160 ? 1 : Math.ceil(septets / 153);
  return { encoding: "gsm7", segments, units: septets };
}

export function quoteUsage(input: {
  providerPaisePerUnit: number;
  markupPaisePerUnit: number;
  taxBps: number;
  units: number;
}) {
  const values = [
    input.providerPaisePerUnit,
    input.markupPaisePerUnit,
    input.taxBps,
    input.units,
  ];
  if (values.some((value) => !Number.isInteger(value) || value < 0)) {
    throw new Error("invalid_quote");
  }
  if (input.taxBps > 10_000) throw new Error("invalid_quote");
  const providerPaise = input.providerPaisePerUnit * input.units;
  const markupPaise = input.markupPaisePerUnit * input.units;
  const taxPaise = Math.round(((providerPaise + markupPaise) * input.taxBps) / 10_000);
  return {
    providerPaise,
    markupPaise,
    taxPaise,
    totalPaise: providerPaise + markupPaise + taxPaise,
  };
}

export function isWithinQuietHours(
  now: Date,
  quiet: { start: string; end: string; timeZone: string },
) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: quiet.timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  const current = hour * 60 + minute;
  const [startHour, startMinute] = quiet.start.split(":").map(Number);
  const [endHour, endMinute] = quiet.end.split(":").map(Number);
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

export function isClock(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Normalize browser time inputs like "09:00:00" to "09:00". */
export function normalizeClock(value: string) {
  const trimmed = value.trim();
  const match = trimmed.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (!match) return "";
  return `${match[1]}:${match[2]}`;
}
