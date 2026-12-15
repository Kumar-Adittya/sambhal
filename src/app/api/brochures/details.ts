/** Brochure details are free-form JSON from the brochure builder. Keep them a small plain object. */
export const MAX_DETAILS_BYTES = 64 * 1024;

export function cleanDetails(raw: unknown): { ok: true; json: string } | { ok: false; error: string } {
  if (raw == null) return { ok: true, json: "{}" };
  if (typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "details must be an object" };
  const json = JSON.stringify(raw);
  if (json.length > MAX_DETAILS_BYTES) return { ok: false, error: "details too large" };
  return { ok: true, json };
}
