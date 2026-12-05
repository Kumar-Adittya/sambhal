/**
 * Client-safe flag mirror. NEXT_PUBLIC_ is optional; without it the UI defaults
 * to admin-managed (top-up hidden). Server APIs still enforce the private env flag.
 */
export function isCommunicationsWalletTopupEnabledClient() {
  const raw =
    process.env.NEXT_PUBLIC_COMMUNICATIONS_WALLET_TOPUP_ENABLED?.trim().toLowerCase() ||
    "";
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}
