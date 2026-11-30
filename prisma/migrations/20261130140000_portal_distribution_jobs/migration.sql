-- Phase 2 distribution engine: expanded publication statuses + DB-backed jobs

UPDATE "portal_listings"
SET "status" = 'awaiting_approval'
WHERE "status" IN ('publishing_pending', 'update_pending');

UPDATE "portal_listings"
SET "status" = 'processing'
WHERE "status" = 'delist_pending';

ALTER TABLE "portal_listings" DROP CONSTRAINT IF EXISTS "portal_listings_status_check";
ALTER TABLE "portal_listings"
  ADD CONSTRAINT "portal_listings_status_check" CHECK ("status" IN (
    'draft',
    'validation_failed',
    'queued',
    'processing',
    'awaiting_approval',
    'published',
    'rejected',
    'failed',
    'expired',
    'delisted',
    'demo_simulated'
  ));

CREATE TABLE IF NOT EXISTS "portal_publish_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "listing_id" UUID NOT NULL,
  "portal_listing_id" UUID,
  "portal_code" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "demo" BOOLEAN NOT NULL DEFAULT false,
  "request_meta" JSONB NOT NULL DEFAULT '{}',
  "result_meta" JSONB NOT NULL DEFAULT '{}',
  "last_error" TEXT,
  "available_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "started_at" TIMESTAMPTZ,
  "finished_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "portal_publish_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "portal_publish_jobs_poll_idx"
  ON "portal_publish_jobs"("status", "available_at", "created_at");
CREATE INDEX IF NOT EXISTS "portal_publish_jobs_account_idx"
  ON "portal_publish_jobs"("account_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "portal_publish_jobs_listing_idx"
  ON "portal_publish_jobs"("account_id", "listing_id", "portal_code");

DO $$ BEGIN
  ALTER TABLE "portal_publish_jobs"
    ADD CONSTRAINT "portal_publish_jobs_account_id_fkey"
    FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "portal_publish_jobs"
    ADD CONSTRAINT "portal_publish_jobs_listing_id_fkey"
    FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "portal_publish_jobs"
    ADD CONSTRAINT "portal_publish_jobs_portal_listing_id_fkey"
    FOREIGN KEY ("portal_listing_id") REFERENCES "portal_listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
