/**
 * Next.js instrumentation — production boot checks for communications security.
 * Does not run provider sends. Fail closed when production config is unsafe.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;
  const { assertCommunicationsProductionReady } = await import("@/lib/communications/env");
  try {
    assertCommunicationsProductionReady();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[communications] production config blocked startup");
    console.error(message);
    if (
      process.env.NODE_ENV === "production" ||
      process.env.VERCEL_ENV === "production" ||
      process.env.COMMUNICATIONS_PROVIDER_MODE === "live"
    ) {
      throw error;
    }
  }
}
