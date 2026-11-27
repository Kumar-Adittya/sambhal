export const DEFAULT_PAGE_SIZE = 10;

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export function spGet(sp: SearchParamsRecord, key: string, fallback = "") {
  const value = sp[key];
  if (Array.isArray(value)) return value[0] || fallback;
  return value || fallback;
}

export function parsePage(
  sp: SearchParamsRecord,
  pageSize = DEFAULT_PAGE_SIZE,
  pageKey = "page",
) {
  const raw = Number(spGet(sp, pageKey, "1"));
  const page = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 1;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function paginate<T>(items: T[], page: number, pageSize = DEFAULT_PAGE_SIZE) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    rows: items.slice(start, start + pageSize),
    total,
    totalPages,
    page: safePage,
    pageSize,
    from: total === 0 ? 0 : start + 1,
    to: Math.min(start + pageSize, total),
  };
}

export function buildQuery(
  base: SearchParamsRecord,
  patch: Record<string, string | number | null | undefined>,
  options?: { pageKey?: string },
) {
  const pageKey = options?.pageKey || "page";
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(base)) {
    if (value == null || value === "" || key === pageKey) continue;
    if (Array.isArray(value)) {
      for (const item of value) if (item) next.append(key, item);
    } else {
      next.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === "" || value === "all") next.delete(key);
    else next.set(key, String(value));
  }
  const qs = next.toString();
  return qs ? `?${qs}` : "";
}

export function matchesQuery(haystack: Array<string | null | undefined>, q: string) {
  if (!q.trim()) return true;
  const needle = q.trim().toLowerCase();
  return haystack.some((part) => String(part || "").toLowerCase().includes(needle));
}
