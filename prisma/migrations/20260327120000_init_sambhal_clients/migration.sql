-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "product_name" TEXT NOT NULL DEFAULT 'Sambhal Property',
    "status" TEXT NOT NULL DEFAULT 'onboarding',
    "owner_email" TEXT,
    "owner_user_id" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "subscription_plan" TEXT DEFAULT 'starter',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dealer_profiles" (
    "account_id" UUID NOT NULL,
    "business_name" TEXT NOT NULL,
    "owner_name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "whatsapp_number" TEXT,
    "email" TEXT,
    "business_address" TEXT,
    "city" TEXT,
    "logo_url" TEXT,
    "profile_photo_url" TEXT,
    "maps_url" TEXT,
    "description" TEXT,
    "onboarding_step" INTEGER NOT NULL DEFAULT 1,
    "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dealer_profiles_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "account_config" (
    "account_id" UUID NOT NULL,
    "business_type" TEXT,
    "property_segments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "listing_intents" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cities_served" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "localities_served" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "business_hours" JSONB NOT NULL DEFAULT '{}',
    "languages" TEXT[] DEFAULT ARRAY['English', 'Hindi']::TEXT[],
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "timezone" TEXT DEFAULT 'Asia/Kolkata',
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_config_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "account_wa" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "waba_id" TEXT,
    "phone_number_id" TEXT,
    "display_number" TEXT,
    "connection_status" TEXT NOT NULL DEFAULT 'disconnected',
    "welcome_message" TEXT,
    "auto_replies" BOOLEAN NOT NULL DEFAULT true,
    "lead_qualification" BOOLEAN NOT NULL DEFAULT true,
    "appointment_booking" BOOLEAN NOT NULL DEFAULT true,
    "callback_management" BOOLEAN NOT NULL DEFAULT true,
    "quotation_automation" BOOLEAN NOT NULL DEFAULT true,
    "human_handover_pause_minutes" INTEGER NOT NULL DEFAULT 60,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_wa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_caps" (
    "account_id" UUID NOT NULL,
    "max_jobs" INTEGER NOT NULL DEFAULT 4,
    "max_messages_per_day" INTEGER NOT NULL DEFAULT 500,
    "estimated_automation_cost_inr" DECIMAL(12,2) DEFAULT 0,
    "messages_today" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_caps_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "microsite_templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "microsite_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "microsite_settings" (
    "account_id" UUID NOT NULL,
    "template_id" TEXT NOT NULL DEFAULT 'luxury',
    "logo_url" TEXT,
    "primary_color" TEXT DEFAULT '#0F3D2E',
    "accent_color" TEXT DEFAULT '#C4A35A',
    "banner_images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "contact_phone" TEXT,
    "contact_email" TEXT,
    "contact_whatsapp" TEXT,
    "website_path" TEXT,
    "custom_domain" TEXT,
    "sections" JSONB NOT NULL DEFAULT '{}',
    "hero_title" TEXT,
    "hero_subtitle" TEXT,
    "about_text" TEXT,
    "why_choose_us" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "testimonials" JSONB NOT NULL DEFAULT '[]',
    "seo_title" TEXT,
    "seo_description" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "microsite_settings_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "listings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "property_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "property_type" TEXT NOT NULL,
    "listing_type" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'residential',
    "city" TEXT NOT NULL,
    "locality" TEXT NOT NULL,
    "address" TEXT,
    "lat" DECIMAL(10,7),
    "lng" DECIMAL(10,7),
    "price" DECIMAL(14,2) NOT NULL,
    "negotiable" BOOLEAN NOT NULL DEFAULT true,
    "bhk" DECIMAL(4,1),
    "bathrooms" DECIMAL(4,1),
    "area" DECIMAL(12,2),
    "area_unit" TEXT DEFAULT 'sqft',
    "carpet_area" DECIMAL(12,2),
    "builtup_area" DECIMAL(12,2),
    "furnishing" TEXT,
    "floor_no" TEXT,
    "total_floors" INTEGER,
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "video_url" TEXT,
    "availability" TEXT NOT NULL DEFAULT 'available',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "expiry_date" DATE,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "sheet_row_id" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "whatsapp_number" TEXT,
    "email" TEXT,
    "interested_type" TEXT,
    "preferred_location" TEXT,
    "budget_min" DECIMAL(14,2),
    "budget_max" DECIMAL(14,2),
    "intent" TEXT,
    "message" TEXT,
    "listing_id" UUID,
    "source" TEXT NOT NULL DEFAULT 'website',
    "campaign_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'new',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "score" INTEGER NOT NULL DEFAULT 0,
    "score_label" TEXT NOT NULL DEFAULT 'cold',
    "score_explanation" TEXT,
    "follow_up_at" TIMESTAMPTZ(6),
    "consent" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "listing_id" UUID,
    "lead_id" UUID,
    "customer_name" TEXT NOT NULL,
    "customer_phone" TEXT NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "duration_minutes" INTEGER NOT NULL DEFAULT 45,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "outcome" TEXT,
    "notes" TEXT,
    "visitors_count" INTEGER DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "callback_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "lead_id" UUID,
    "customer_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "preferred_at" TIMESTAMPTZ(6),
    "query" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "notes" TEXT,
    "next_follow_up_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "callback_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_qr_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "listing_id" UUID,
    "kind" TEXT NOT NULL,
    "target_url" TEXT NOT NULL,
    "template_id" TEXT NOT NULL DEFAULT 'classic',
    "scan_count" INTEGER NOT NULL DEFAULT 0,
    "enquiry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_qr_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketing_campaigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "medium" TEXT,
    "campaign_key" TEXT NOT NULL,
    "listing_id" UUID,
    "landing_path" TEXT,
    "spend_inr" DECIMAL(12,2) DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "account_id" UUID NOT NULL,
    "email_leads" BOOLEAN NOT NULL DEFAULT true,
    "whatsapp_leads" BOOLEAN NOT NULL DEFAULT true,
    "visit_reminders" BOOLEAN NOT NULL DEFAULT true,
    "callback_reminders" BOOLEAN NOT NULL DEFAULT true,
    "quotation_alerts" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("account_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_slug_key" ON "accounts"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "account_wa_account_id_key" ON "account_wa"("account_id");

-- CreateIndex
CREATE INDEX "listings_account_id_city_locality_idx" ON "listings"("account_id", "city", "locality");

-- CreateIndex
CREATE INDEX "listings_account_id_active_featured_idx" ON "listings"("account_id", "active", "featured");

-- CreateIndex
CREATE UNIQUE INDEX "listings_account_id_property_code_key" ON "listings"("account_id", "property_code");

-- CreateIndex
CREATE INDEX "leads_account_id_status_score_label_idx" ON "leads"("account_id", "status", "score_label");

-- CreateIndex
CREATE UNIQUE INDEX "marketing_campaigns_account_id_campaign_key_key" ON "marketing_campaigns"("account_id", "campaign_key");

-- AddForeignKey
ALTER TABLE "dealer_profiles" ADD CONSTRAINT "dealer_profiles_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_config" ADD CONSTRAINT "account_config_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_wa" ADD CONSTRAINT "account_wa_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_caps" ADD CONSTRAINT "usage_caps_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "microsite_settings" ADD CONSTRAINT "microsite_settings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "microsite_settings" ADD CONSTRAINT "microsite_settings_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "microsite_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "marketing_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visits" ADD CONSTRAINT "visits_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visits" ADD CONSTRAINT "visits_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visits" ADD CONSTRAINT "visits_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "callback_requests" ADD CONSTRAINT "callback_requests_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "callback_requests" ADD CONSTRAINT "callback_requests_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_qr_codes" ADD CONSTRAINT "property_qr_codes_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_qr_codes" ADD CONSTRAINT "property_qr_codes_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

