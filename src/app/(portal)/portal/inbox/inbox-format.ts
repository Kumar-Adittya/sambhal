// Display-only date helpers for the WhatsApp inbox. Pinned to dealer time (IST) so
// server and client render the same text.
const TZ = "Asia/Kolkata";

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: TZ,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const shortDateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: TZ,
  day: "numeric",
  month: "short",
});
const longDateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: TZ,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function toDate(value: string | Date | null | undefined) {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dayKey(value: string | Date | null | undefined) {
  const d = toDate(value);
  return d ? dayKeyFmt.format(d) : "";
}

function dayOffset(d: Date, now = new Date()) {
  const a = Date.parse(dayKeyFmt.format(d));
  const b = Date.parse(dayKeyFmt.format(now));
  return Math.round((b - a) / 86400000);
}

/** Conversation list stamp: "4:22 pm" today, "Yesterday", then "7 Dec". */
export function listStamp(value: string | Date | null | undefined) {
  const d = toDate(value);
  if (!d) return "";
  const off = dayOffset(d);
  if (off === 0) return timeFmt.format(d).toLowerCase();
  if (off === 1) return "Yesterday";
  return shortDateFmt.format(d);
}

/** Message bubble time: "4:22 pm". */
export function bubbleTime(value: string | Date | null | undefined) {
  const d = toDate(value);
  return d ? timeFmt.format(d).toLowerCase() : "";
}

/** Day separator label: "Today", "Yesterday", "Sun, 7 Dec 2026". */
export function dayLabel(value: string | Date | null | undefined) {
  const d = toDate(value);
  if (!d) return "";
  const off = dayOffset(d);
  if (off === 0) return "Today";
  if (off === 1) return "Yesterday";
  return longDateFmt.format(d);
}
