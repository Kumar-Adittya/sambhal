/**
 * Move existing media (old local-disk property uploads and base64 images saved in the DB)
 * into the central object store. See src/lib/storage/legacy-migration.ts.
 *
 *   npm run media:migrate                 # dry run: lists what would move, writes a report
 *   npm run media:migrate -- --apply      # upload, record media_assets, rewrite DB references
 *   npm run media:migrate -- --apply --verify
 *   npm run media:migrate -- --rollback reports/media-migration-<ts>.json
 *
 * Options: --legacy-driver local|s3 (where /media/listings/ files were stored; default local),
 *          --limit N, --out <dir> (default ./reports).
 * Needs DATABASE_URL and the OBJECT_STORAGE_* variables of the target bucket.
 * Never deletes original files. Run where the old files are (e.g. the Railway service shell
 * if a volume holds .data/object-storage).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

function arg(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const has = (name: string) => process.argv.includes(name);

async function main() {
  const { ensureSeeded } = await import("@/lib/db");
  await ensureSeeded();
  const mig = await import("@/lib/storage/legacy-migration");
  const outDir = arg("--out") || "reports";
  await mkdir(outDir, { recursive: true });

  const rollbackFile = arg("--rollback");
  if (rollbackFile) {
    const report = JSON.parse(await readFile(rollbackFile, "utf8"));
    const restored = await mig.rollbackMigration(report);
    console.log(`rollback: restored ${restored} references (stored objects were kept)`);
    return;
  }

  const { resolveStorageDriver } = await import("@/lib/storage/object-store");
  const apply = has("--apply");
  if (apply && resolveStorageDriver() !== "s3" && !has("--allow-local")) {
    console.error("Target storage is not S3. Set OBJECT_STORAGE_* variables (or pass --allow-local for a test run).");
    process.exit(2);
  }
  const legacyDriver = (arg("--legacy-driver") as "local" | "s3") || "local";
  const report = await mig.migrateLegacyMedia({
    apply,
    legacyDriver,
    limit: arg("--limit") ? Number(arg("--limit")) : undefined,
    log: (m) => console.log(m),
  });
  if (apply && has("--verify")) {
    const v = await mig.verifyMigration(report, legacyDriver);
    console.log(`verify: ${v.verified} ok, ${v.failed} failed`);
  }
  const file = path.join(outDir, `media-migration-${report.started_at.replace(/[:.]/g, "-")}.json`);
  await writeFile(file, JSON.stringify(report, null, 2));
  console.log(`\n${apply ? "APPLIED" : "DRY RUN"} totals:`, report.totals);
  console.log(`report (also the rollback file): ${file}`);
  if (report.totals.failed || report.totals.verify_failed) process.exitCode = 1;
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
