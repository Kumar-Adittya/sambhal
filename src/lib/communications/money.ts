export function asPaise(value: unknown): number {
  const n = typeof value === "bigint" ? Number(value) : Number(value);
  if (!Number.isSafeInteger(n)) throw new Error("invalid_paise");
  return n;
}

export function inrToPaise(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error("invalid_amount");
  const paise = Math.round(n * 100);
  if (!Number.isSafeInteger(paise) || paise === 0) throw new Error("invalid_amount");
  return paise;
}

export function formatPaise(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}
