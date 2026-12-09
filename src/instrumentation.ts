/**
 * Next.js instrumentation — production boot checks for communications security.
 * Does not run provider sends. Fail closed when production config is unsafe.
 * On Railway (no Vercel Cron), optionally starts the due-campaign dispatch loop.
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

  try {
    const { startLeadArchiveLoop } = await import("@/lib/leads/archive-loop");
    startLeadArchiveLoop();
  } catch (error) {
    console.error(
      "[leads] archive loop failed to start",
      error instanceof Error ? error.message : error,
    );
  }

  try {
    const { startCommunicationsDispatchLoop } = await import(
      "@/lib/communications/dispatch-loop"
    );
    startCommunicationsDispatchLoop();
  } catch (error) {
    console.error(
      "[communications] dispatch loop failed to start",
      error instanceof Error ? error.message : error,
    );
  }
}
