/**
 * Delete uploads that never finished or were never attached to a saved property/microsite
 * (older than 24 hours by default). Safe to run daily (Railway cron).
 *   npm run media:purge -- --hours 48
 */
async function main() {
  const i = process.argv.indexOf("--hours");
  const hours = i >= 0 ? Number(process.argv[i + 1]) : 24;
  const { ensureSeeded } = await import("@/lib/db");
  await ensureSeeded();
  const { purgeAbandonedUploads } = await import("@/lib/storage/media-service");
  console.log(`purged ${await purgeAbandonedUploads(Number.isFinite(hours) && hours >= 1 ? hours : 24)} abandoned uploads`);
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
