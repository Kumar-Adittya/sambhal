ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "assigned_to_user_id" UUID;

DO $$ BEGIN
  ALTER TABLE "leads"
    ADD CONSTRAINT "leads_assigned_to_user_id_fkey"
    FOREIGN KEY ("assigned_to_user_id") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "leads_account_assigned_idx"
  ON "leads"("account_id", "assigned_to_user_id");

CREATE TABLE IF NOT EXISTS "lead_assignment_rules" (
  "account_id" UUID NOT NULL,
  "strategy" TEXT NOT NULL DEFAULT 'property_owner',
  "default_user_id" UUID,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "config" JSONB NOT NULL DEFAULT '{}',
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lead_assignment_rules_pkey" PRIMARY KEY ("account_id")
);

DO $$ BEGIN
  ALTER TABLE "lead_assignment_rules"
    ADD CONSTRAINT "lead_assignment_rules_account_id_fkey"
    FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "portal_webhook_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID,
  "portal_code" TEXT NOT NULL,
  "webhook_event_id" UUID,
  "channel" TEXT NOT NULL DEFAULT 'webhook',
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
  CONSTRAINT "portal_webhook_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "portal_webhook_jobs_poll_idx"
  ON "portal_webhook_jobs"("status", "available_at", "created_at");
CREATE INDEX IF NOT EXISTS "portal_webhook_jobs_account_idx"
  ON "portal_webhook_jobs"("account_id", "created_at" DESC);
