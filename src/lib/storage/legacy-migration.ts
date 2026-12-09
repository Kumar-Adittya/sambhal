/**
 * Moves existing media into the central object store and media_assets. Server/CLI only.
 *
 * Sources it understands:
 *  - /media/listings/<account>/listing-media/... (PR #41 local-disk uploads), read with the old driver
 *  - data:image/...;base64 URLs saved straight into the DB by the old microsite editor/onboarding
 * Columns covered: listings.images (order kept), listings.video_url, microsite_settings.logo_url,
 * microsite_settings.banner_images, brands.logo_url, dealer_profiles.logo_url / profile_photo_url.
 * External https:// links (Unsplash, portals…) are left as they are.
 *
 * Safe by design: dry run unless apply=true; originals are never deleted; already-migrated
 * values (/media/a/...) and files with an existing media_assets.legacy_url are skipped; each
 * DB value is only replaced if it still equals what was read (no lost concurrent edits);
 * the report doubles as rollback information.
 */
import { createHash } from "node:crypto";
import { sql, sqlOne } from "@/lib/db";
import { LISTING_MEDIA_PURPOSE } from "@/lib/listing-media";
import { assetIdFromUrl, type MediaModule } from "@/lib/media-rules";
import { getTenantObject, type StorageDriverName } from "./object-store";
import { publicUrl, readAssetBytes, uploadFile, type MediaAsset } from "./media-service";

export type MigrationEntry = {
  table: string;
  row_id: string;
  column: string;
  index: number | null;
  tenant_id: string;
  old_value: string;
  new_value: string | null;
  asset_id: string | null;
  status: "migrated" | "would_migrate" | "skipped" | "failed" | "verified" | "verify_failed";
  reason?: string;
};

export type MigrationReport = {
  started_at: string;
  finished_at?: string;
  apply: boolean;
  legacy_driver: StorageDriverName;
  totals: Record<MigrationEntry["status"], number>;
  entries: MigrationEntry[];
};

type Target = { module: MediaModule; role: string; entityType: string | null; entityId: string | null };

const shortOld = (v: string) => (v.startsWith("data:") ? `${v.slice(0, 40)}…(${v.length} chars)` : v);

function isLegacy(value: string | null | undefined): value is string {
  if (!value) return false;
  if (assetIdFromUrl(value)) return false;
  return value.startsWith("/media/listings/") || /^data:(image|video|application\/pdf)[^;,]*;base64,/i.test(value);
}

async function readLegacy(value: string, legacyDriver: StorageDriverName): Promise<{ body: Buffer; name: string }> {
  if (value.startsWith("data:")) {
    const m = /^data:([^;,]+);base64,([\s\S]*)$/i.exec(value);
    if (!m) throw new Error("bad_data_url");
    const ext = (m[1].split("/")[1] || "bin").replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "");
    return { body: Buffer.from(m[2], "base64"), name: `migrated.${ext}` };
  }
  const segments = value
    .split("?")[0]
    .replace(/^\/media\/listings\//, "")
    .split("/")
    .map((s) => decodeURIComponent(s));
  if (segments.length < 3 || segments[1] !== LISTING_MEDIA_PURPOSE) throw new Error("unrecognised_media_path");
  const key = segments.join("/");
  const body = await getTenantObject({ accountId: segments[0], key, driver: legacyDriver });
  return { body, name: segments[segments.length - 1].replace(/^[0-9a-f]{24}-/, "") };
}

type Slot = {
  table: string;
  rowId: string;
  column: string;
  index: number | null;
  tenantId: string;
  value: string;
  target: Target;
};

async function collectSlots(): Promise<Slot[]> {
  const slots: Slot[] = [];
  const listings = await sql<{ id: string; account_id: string; images: string[] | null; video_url: string | null }>(
    `select id, account_id, images, video_url from listings order by account_id, id`,
  );
  for (const l of listings) {
    (l.images || []).forEach((v, i) => {
      if (isLegacy(v))
        slots.push({
          table: "listings",
          rowId: l.id,
          column: "images",
          index: i,
          tenantId: l.account_id,
          value: v,
          target: { module: "properties", role: i === 0 ? "cover" : "gallery", entityType: "listing", entityId: l.id },
        });
    });
    if (isLegacy(l.video_url))
      slots.push({
        table: "listings",
        rowId: l.id,
        column: "video_url",
        index: null,
        tenantId: l.account_id,
        value: l.video_url,
        target: { module: "properties", role: "video", entityType: "listing", entityId: l.id },
      });
  }

  const sites = await sql<{ account_id: string; logo_url: string | null; banner_images: string[] | null }>(
    `select account_id, logo_url, banner_images from microsite_settings`,
  );
  for (const m of sites) {
    const base = { module: "microsites" as const, entityType: "microsite", entityId: "main" };
    if (isLegacy(m.logo_url))
      slots.push({
        table: "microsite_settings",
        rowId: m.account_id,
        column: "logo_url",
        index: null,
        tenantId: m.account_id,
        value: m.logo_url,
        target: { ...base, role: "logo" },
      });
    (m.banner_images || []).forEach((v, i) => {
      if (isLegacy(v))
        slots.push({
          table: "microsite_settings",
          rowId: m.account_id,
          column: "banner_images",
          index: i,
          tenantId: m.account_id,
          value: v,
          target: { ...base, role: "banner" },
        });
    });
  }

  const brands = await sql<{ id: string; account_id: string; logo_url: string | null }>(
    `select id, account_id, logo_url from brands`,
  ).catch(() => []);
  for (const b of brands) {
    if (isLegacy(b.logo_url))
      slots.push({
        table: "brands",
        rowId: b.id,
        column: "logo_url",
        index: null,
        tenantId: b.account_id,
        value: b.logo_url,
        target: { module: "company", role: "logo", entityType: "brand", entityId: b.id },
      });
  }

  const profiles = await sql<{ account_id: string; logo_url: string | null; profile_photo_url: string | null }>(
    `select account_id, logo_url, profile_photo_url from dealer_profiles`,
  );
  for (const p of profiles) {
    if (isLegacy(p.logo_url))
      slots.push({
        table: "dealer_profiles",
        rowId: p.account_id,
        column: "logo_url",
        index: null,
        tenantId: p.account_id,
        value: p.logo_url,
        target: { module: "company", role: "logo", entityType: "account", entityId: p.account_id },
      });
    if (isLegacy(p.profile_photo_url))
      slots.push({
        table: "dealer_profiles",
        rowId: p.account_id,
        column: "profile_photo_url",
        index: null,
        tenantId: p.account_id,
        value: p.profile_photo_url,
        target: { module: "company", role: "branding", entityType: "account", entityId: p.account_id },
      });
  }
  return slots;
}

const KEY_COLUMN: Record<string, string> = {
  listings: "id",
  microsite_settings: "account_id",
  brands: "id",
  dealer_profiles: "account_id",
};

/** Replace one value only if it is still the value we migrated (compare-and-set). */
async function replaceValue(slot: Slot, newValue: string) {
  const keyCol = KEY_COLUMN[slot.table];
  if (slot.index === null) {
    const rows = await sql(
      `update ${slot.table} set ${slot.column}=$3 where ${keyCol}=$1 and ${slot.column}=$2 returning 1`,
      [slot.rowId, slot.value, newValue],
    );
    return rows.length > 0;
  }
  // Postgres arrays are 1-based.
  const rows = await sql(
    `update ${slot.table} set ${slot.column}[$3]=$4 where ${keyCol}=$1 and ${slot.column}[$3]=$2 returning 1`,
    [slot.rowId, slot.value, slot.index + 1, newValue],
  );
  return rows.length > 0;
}

export async function migrateLegacyMedia(opts: {
  apply: boolean;
  legacyDriver?: StorageDriverName;
  limit?: number;
  log?: (msg: string) => void;
}): Promise<MigrationReport> {
  const log = opts.log ?? (() => undefined);
  const legacyDriver = opts.legacyDriver ?? "local";
  const report: MigrationReport = {
    started_at: new Date().toISOString(),
    apply: opts.apply,
    legacy_driver: legacyDriver,
    totals: { migrated: 0, would_migrate: 0, skipped: 0, failed: 0, verified: 0, verify_failed: 0 },
    entries: [],
  };
  const slugs = new Map((await sql<{ id: string; slug: string }>(`select id, slug from accounts`)).map((a) => [a.id, a.slug]));
  const slots = (await collectSlots()).slice(0, opts.limit ?? Number.MAX_SAFE_INTEGER);
  log(`found ${slots.length} legacy file references`);

  for (const slot of slots) {
    const entry: MigrationEntry = {
      table: slot.table,
      row_id: slot.rowId,
      column: slot.column,
      index: slot.index,
      tenant_id: slot.tenantId,
      old_value: slot.value,
      new_value: null,
      asset_id: null,
      status: "skipped",
    };
    try {
      const slug = slugs.get(slot.tenantId);
      if (!slug) throw new Error("tenant_not_found");
      // Same file already migrated (e.g. a re-run, or the same photo used twice)?
      const existing = await sqlOne<MediaAsset>(
        `select * from media_assets where tenant_id=$1 and legacy_url=$2 and status='ready' limit 1`,
        [slot.tenantId, slot.value],
      );
      let asset = existing;
      if (!opts.apply) {
        const { body } = await readLegacy(slot.value, legacyDriver);
        entry.status = existing ? "skipped" : "would_migrate";
        entry.reason = existing ? "already_in_store" : `${body.byteLength} bytes`;
        if (existing) entry.new_value = publicUrl(existing);
      } else {
        if (!asset) {
          const { body, name } = await readLegacy(slot.value, legacyDriver);
          asset = await uploadFile({
            tenant: { id: slot.tenantId, slug },
            target: slot.target,
            fileName: name,
            body,
            sortOrder: slot.index ?? 0,
            legacyUrl: slot.value,
          });
        }
        entry.asset_id = asset.id;
        entry.new_value = publicUrl(asset);
        const replaced = await replaceValue(slot, entry.new_value);
        entry.status = replaced ? "migrated" : "skipped";
        if (!replaced) entry.reason = "value_changed_since_read";
      }
    } catch (error) {
      entry.status = "failed";
      entry.reason = error instanceof Error ? error.message : String(error);
    }
    report.totals[entry.status] += 1;
    report.entries.push({ ...entry, old_value: entry.old_value });
    log(`${entry.status.padEnd(13)} ${slot.table}.${slot.column}${slot.index !== null ? `[${slot.index}]` : ""} ${shortOld(slot.value)}${entry.reason ? ` (${entry.reason})` : ""}`);
  }
  report.finished_at = new Date().toISOString();
  return report;
}

/** Re-read every migrated object and compare its checksum with the original bytes. */
export async function verifyMigration(report: MigrationReport, legacyDriver: StorageDriverName = "local") {
  let ok = 0;
  let bad = 0;
  for (const e of report.entries) {
    if (e.status !== "migrated" || !e.asset_id) continue;
    try {
      const asset = await sqlOne<MediaAsset>(`select * from media_assets where id=$1`, [e.asset_id]);
      if (!asset) throw new Error("asset_missing");
      const stored = await readAssetBytes(asset);
      const original = await readLegacy(e.old_value, legacyDriver);
      const same =
        createHash("sha256").update(stored).digest("hex") === createHash("sha256").update(original.body).digest("hex");
      e.status = same ? "verified" : "verify_failed";
      if (!same) e.reason = "checksum_mismatch";
    } catch (error) {
      e.status = "verify_failed";
      e.reason = error instanceof Error ? error.message : String(error);
    }
    if (e.status === "verified") ok += 1;
    else bad += 1;
  }
  report.totals.verified = ok;
  report.totals.verify_failed = bad;
  return { verified: ok, failed: bad };
}

/** Put the old values back for every entry that is still pointing at its migrated URL. */
export async function rollbackMigration(report: MigrationReport) {
  let restored = 0;
  for (const e of report.entries) {
    if (!e.new_value || !["migrated", "verified", "verify_failed"].includes(e.status)) continue;
    const slot: Slot = {
      table: e.table,
      rowId: e.row_id,
      column: e.column,
      index: e.index,
      tenantId: e.tenant_id,
      value: e.new_value,
      target: { module: "general", role: "image", entityType: null, entityId: null },
    };
    if (await replaceValue(slot, e.old_value)) restored += 1;
  }
  return restored;
}
