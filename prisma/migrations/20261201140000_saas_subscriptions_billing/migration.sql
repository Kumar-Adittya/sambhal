CREATE TABLE IF NOT EXISTS "subscription_plans" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "price_inr_monthly" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "price_inr_yearly" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "is_public" BOOLEAN NOT NULL DEFAULT true,
  "is_custom" BOOLEAN NOT NULL DEFAULT false,
  "razorpay_plan_id_monthly" TEXT,
  "razorpay_plan_id_yearly" TEXT,
  "trial_days" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "subscription_plans_code_key" ON "subscription_plans"("code");

CREATE TABLE IF NOT EXISTS "plan_features" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "plan_id" UUID NOT NULL,
  "feature_key" TEXT NOT NULL,
  "feature_value" TEXT NOT NULL,
  "value_type" TEXT NOT NULL DEFAULT 'number',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "plan_features_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "billing_coupons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "description" TEXT,
  "percent_off" DECIMAL(5,2),
  "amount_off_inr" DECIMAL(12,2),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "max_redemptions" INTEGER,
  "redemption_count" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "billing_coupons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "billing_coupons_code_key" ON "billing_coupons"("code");

CREATE TABLE IF NOT EXISTS "subscriptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "plan_id" UUID NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'trialing',
  "billing_cycle" TEXT NOT NULL DEFAULT 'monthly',
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "current_period_start" TIMESTAMPTZ,
  "current_period_end" TIMESTAMPTZ,
  "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
  "cancelled_at" TIMESTAMPTZ,
  "razorpay_subscription_id" TEXT,
  "razorpay_customer_id" TEXT,
  "coupon_id" UUID,
  "demo" BOOLEAN NOT NULL DEFAULT false,
  "meta" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "subscription_id" UUID,
  "plan_id" UUID,
  "amount_inr" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" TEXT NOT NULL DEFAULT 'created',
  "provider" TEXT NOT NULL DEFAULT 'razorpay',
  "razorpay_order_id" TEXT,
  "razorpay_payment_id" TEXT,
  "razorpay_signature" TEXT,
  "verification_token" TEXT,
  "idempotency_key" TEXT,
  "failure_reason" TEXT,
  "refund_status" TEXT,
  "demo" BOOLEAN NOT NULL DEFAULT false,
  "meta" JSONB NOT NULL DEFAULT '{}',
  "paid_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "invoices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "subscription_id" UUID,
  "payment_id" UUID,
  "invoice_number" TEXT NOT NULL,
  "amount_inr" DECIMAL(12,2) NOT NULL,
  "tax_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "period_start" TIMESTAMPTZ,
  "period_end" TIMESTAMPTZ,
  "issued_at" TIMESTAMPTZ,
  "pdf_html" TEXT,
  "meta" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "billing_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID,
  "provider_event_id" TEXT,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "processed" BOOLEAN NOT NULL DEFAULT false,
  "processing_error" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "billing_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "usage_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "account_id" UUID NOT NULL,
  "metric_key" TEXT NOT NULL,
  "period_ym" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "usage_records_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "billing_email" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "state" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "suspended_reason" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "subscription_status" TEXT;
ALTER TABLE "dealer_profiles" ADD COLUMN IF NOT EXISTS "state" TEXT;
ALTER TABLE "dealer_profiles" ADD COLUMN IF NOT EXISTS "logo_url" TEXT;
