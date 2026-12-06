/** Client/server-safe parsers for Meta Embedded Signup sessionInfo payloads (Phase 2). */

export type EmbeddedSignupSessionAssets = {
  phone_number_id?: string;
  waba_id?: string;
  display_number?: string;
};

/**
 * Parse Meta Embedded Signup sessionInfo / WA_EMBEDDED_SIGNUP postMessage payloads.
 * Happy path should not require manual WABA/phone entry when sessionInfo is present.
 */
export function parseEmbeddedSignupSessionMessage(
  data: unknown,
): EmbeddedSignupSessionAssets | null {
  if (data == null) return null;
  let parsed: unknown = data;
  if (typeof data === "string") {
    try {
      parsed = JSON.parse(data) as unknown;
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object") return null;
  const root = parsed as Record<string, unknown>;
  const type = String(root.type || root.event || "").toLowerCase();
  if (
    type &&
    !/wa_embedded_signup|embedded.?signup|finish|finish_only_waba|account_update/i.test(type)
  ) {
    if (!root.data && !root.sessionInfo && !root.phone_number_id && !root.waba_id) {
      return null;
    }
  }
  const session =
    (root.data as Record<string, unknown> | undefined) ||
    (root.sessionInfo as Record<string, unknown> | undefined) ||
    root;
  const phone =
    String(
      session.phone_number_id ||
        session.phoneNumberId ||
        (session.phone_number as Record<string, unknown> | undefined)?.id ||
        "",
    ).trim() || undefined;
  const waba =
    String(
      session.waba_id ||
        session.wabaId ||
        session.whatsapp_business_account_id ||
        (session.waba as Record<string, unknown> | undefined)?.id ||
        "",
    ).trim() || undefined;
  const display =
    String(
      session.display_phone_number ||
        session.display_number ||
        session.displayPhoneNumber ||
        "",
    ).trim() || undefined;
  if (!phone && !waba) return null;
  return { phone_number_id: phone, waba_id: waba, display_number: display };
}
