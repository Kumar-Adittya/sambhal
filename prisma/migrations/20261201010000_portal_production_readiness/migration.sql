ALTER TABLE "portal_accounts" DROP CONSTRAINT IF EXISTS "portal_accounts_connection_status_check";
ALTER TABLE "portal_accounts"
  ADD CONSTRAINT "portal_accounts_connection_status_check"
  CHECK ("connection_status" IN (
    'demo_mode','not_connected','awaiting_credentials','pending_approval',
    'testing','connected','partially_connected','error'
  ));

ALTER TABLE "portal_accounts" ADD COLUMN IF NOT EXISTS "token_expires_at" TIMESTAMPTZ;
ALTER TABLE "portal_accounts" ADD COLUMN IF NOT EXISTS "last_connection_test_at" TIMESTAMPTZ;
ALTER TABLE "portal_accounts" ADD COLUMN IF NOT EXISTS "last_connection_test_ok" BOOLEAN;
ALTER TABLE "portal_accounts" ADD COLUMN IF NOT EXISTS "webhook_url" TEXT;
ALTER TABLE "portal_accounts" ADD COLUMN IF NOT EXISTS "production_notes" TEXT;

CREATE TABLE IF NOT EXISTS "portal_feed_exports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "portal_code" TEXT NOT NULL,
  "format" TEXT NOT NULL,
  "listing_ids" JSONB NOT NULL DEFAULT '[]',
  "validation_ok" BOOLEAN NOT NULL DEFAULT false,
  "validation_issues" JSONB NOT NULL DEFAULT '[]',
  "byte_size" INTEGER NOT NULL DEFAULT 0,
  "checksum" TEXT,
  "demo" BOOLEAN NOT NULL DEFAULT true,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "portal_feed_exports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "portal_feed_exports_account_idx"
  ON "portal_feed_exports"("account_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "portal_dead_letter_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID,
  "portal_code" TEXT NOT NULL,
  "job_kind" TEXT NOT NULL,
  "source_job_id" UUID,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "last_error" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "resolved" BOOLEAN NOT NULL DEFAULT false,
  "resolved_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "portal_dead_letter_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "portal_dead_letter_open_idx"
  ON "portal_dead_letter_jobs"("account_id", "resolved", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "portal_data_retention" (
  "account_id" UUID NOT NULL,
  "sync_log_days" INTEGER NOT NULL DEFAULT 90,
  "webhook_event_days" INTEGER NOT NULL DEFAULT 90,
  "dead_letter_days" INTEGER NOT NULL DEFAULT 180,
  "mask_pii_in_logs" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "portal_data_retention_pkey" PRIMARY KEY ("account_id")
);
