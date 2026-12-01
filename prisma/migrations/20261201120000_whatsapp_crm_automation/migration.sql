ALTER TABLE "account_wa" ADD COLUMN IF NOT EXISTS "webhook_verify_token_hint" TEXT;
ALTER TABLE "account_wa" ADD COLUMN IF NOT EXISTS "token_expires_at" TIMESTAMPTZ;
ALTER TABLE "account_wa" ADD COLUMN IF NOT EXISTS "last_connection_test_at" TIMESTAMPTZ;
ALTER TABLE "account_wa" ADD COLUMN IF NOT EXISTS "last_connection_test_ok" BOOLEAN;
ALTER TABLE "account_wa" ADD COLUMN IF NOT EXISTS "graph_api_version" TEXT DEFAULT 'v21.0';
ALTER TABLE "account_wa" ADD COLUMN IF NOT EXISTS "mode" TEXT DEFAULT 'demo';

ALTER TABLE "wa_credentials" ADD COLUMN IF NOT EXISTS "webhook_verify_token_encrypted" TEXT;
ALTER TABLE "wa_credentials" ADD COLUMN IF NOT EXISTS "phone_number_id" TEXT;
ALTER TABLE "wa_credentials" ADD COLUMN IF NOT EXISTS "waba_id" TEXT;
ALTER TABLE "wa_credentials" ADD COLUMN IF NOT EXISTS "app_secret_encrypted" TEXT;

ALTER TABLE "conversations" DROP CONSTRAINT IF EXISTS "conversations_status_check";
ALTER TABLE "conversations"
  ADD CONSTRAINT "conversations_status_check"
  CHECK ("status" IN ('open','pending','assigned','resolved','bot','human','closed'));

ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "assigned_to_user_id" UUID;
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "lead_id" UUID;
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "labels" TEXT[] DEFAULT '{}';
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "follow_up_required" BOOLEAN DEFAULT false;
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "inbox_status" TEXT;

ALTER TABLE "conversation_messages" DROP CONSTRAINT IF EXISTS "conversation_messages_direction_check";
ALTER TABLE "conversation_messages"
  ADD CONSTRAINT "conversation_messages_direction_check"
  CHECK ("direction" IN ('inbound','outbound','note'));

ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "delivery_status" TEXT DEFAULT 'pending';
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "provider_message_id" TEXT;
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "error_message" TEXT;
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "attachment_url" TEXT;
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "attachment_type" TEXT;
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "retry_count" INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS "automation_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "rule_id" UUID,
  "trigger_key" TEXT NOT NULL,
  "lead_id" UUID,
  "conversation_id" UUID,
  "visit_id" UUID,
  "dedupe_key" TEXT,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "demo" BOOLEAN NOT NULL DEFAULT true,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "result_meta" JSONB NOT NULL DEFAULT '{}',
  "last_error" TEXT,
  "available_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "started_at" TIMESTAMPTZ,
  "finished_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "automation_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "automation_jobs_poll_idx"
  ON "automation_jobs"("status", "available_at", "created_at");

CREATE TABLE IF NOT EXISTS "wa_opt_outs" (
  "account_id" UUID NOT NULL,
  "wa_id" TEXT NOT NULL,
  "reason" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wa_opt_outs_pkey" PRIMARY KEY ("account_id", "wa_id")
);

ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "whatsapp_consent" BOOLEAN;

ALTER TABLE "visits" ADD COLUMN IF NOT EXISTS "reminder_sent_at" TIMESTAMPTZ;
ALTER TABLE "visits" ADD COLUMN IF NOT EXISTS "confirmation_sent_at" TIMESTAMPTZ;
ALTER TABLE "visits" ADD COLUMN IF NOT EXISTS "feedback" TEXT;
ALTER TABLE "visits" ADD COLUMN IF NOT EXISTS "assigned_agent_id" UUID;

CREATE TABLE IF NOT EXISTS "wa_message_templates" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'en',
  "category" TEXT NOT NULL DEFAULT 'utility',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "body_preview" TEXT,
  "variables" JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wa_message_templates_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "campaign_audience" DROP CONSTRAINT IF EXISTS "campaign_audience_status_check";
ALTER TABLE "campaign_audience"
  ADD CONSTRAINT "campaign_audience_status_check"
  CHECK ("status" IN ('pending','queued','sent','failed','skipped','demo_simulated'));
