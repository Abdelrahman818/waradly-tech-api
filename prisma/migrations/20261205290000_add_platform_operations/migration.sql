CREATE TYPE "AnnouncementSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');
CREATE TYPE "DashboardAudience" AS ENUM ('ADMIN', 'SUPPLIER');
CREATE TYPE "AnalyticsExportType" AS ENUM ('ORDERS', 'SUPPLIERS', 'CUSTOMERS');
CREATE TYPE "AnalyticsExportStatus" AS ENUM ('READY');

CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "severity" "AnnouncementSeverity" NOT NULL DEFAULT 'INFO',
    "requires_acknowledgement" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "announcements_window_check"
        CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at")
);

CREATE TABLE "announcement_acknowledgements" (
    "id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "banners" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "image_url" TEXT NOT NULL,
    "alt_text" TEXT NOT NULL,
    "target_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "banners_window_check"
        CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at")
);

CREATE TABLE "maintenance_settings" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "public_message" TEXT,
    "starts_at" TIMESTAMP(3),
    "updated_by_user_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "maintenance_settings_singleton_check" CHECK ("id" = 'global')
);

CREATE TABLE "marketplace_settings" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "promotion_price" DECIMAL(12,2) NOT NULL DEFAULT 350,
    "verification_monthly_price" DECIMAL(12,2) NOT NULL DEFAULT 100,
    "subscription_grace_days" INTEGER NOT NULL DEFAULT 7,
    "review_edit_window_days" INTEGER NOT NULL DEFAULT 30,
    "updated_by_user_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "marketplace_settings_singleton_check" CHECK ("id" = 'global'),
    CONSTRAINT "marketplace_settings_prices_check"
        CHECK ("promotion_price" >= 0 AND "verification_monthly_price" >= 0),
    CONSTRAINT "marketplace_settings_periods_check"
        CHECK ("subscription_grace_days" >= 0 AND "review_edit_window_days" >= 0)
);

CREATE TABLE "dashboard_preferences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "audience" "DashboardAudience" NOT NULL,
    "preferences" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dashboard_preferences_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "analytics_exports" (
    "id" UUID NOT NULL,
    "requested_by_user_id" UUID NOT NULL,
    "type" "AnalyticsExportType" NOT NULL,
    "status" "AnalyticsExportStatus" NOT NULL DEFAULT 'READY',
    "content" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_exports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admin_audit_logs" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT,
    "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "activity_events" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "event_type" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT,
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "announcement_acknowledgements_announcement_id_user_id_key"
    ON "announcement_acknowledgements"("announcement_id", "user_id");
CREATE INDEX "announcement_acknowledgements_user_id_acknowledged_at_idx"
    ON "announcement_acknowledgements"("user_id", "acknowledged_at");
CREATE INDEX "announcements_is_active_starts_at_ends_at_idx"
    ON "announcements"("is_active", "starts_at", "ends_at");
CREATE INDEX "banners_is_active_starts_at_ends_at_sort_order_idx"
    ON "banners"("is_active", "starts_at", "ends_at", "sort_order");
CREATE UNIQUE INDEX "dashboard_preferences_user_id_audience_key"
    ON "dashboard_preferences"("user_id", "audience");
CREATE INDEX "analytics_exports_requested_by_user_id_created_at_idx"
    ON "analytics_exports"("requested_by_user_id", "created_at");
CREATE INDEX "analytics_exports_expires_at_idx" ON "analytics_exports"("expires_at");
CREATE INDEX "admin_audit_logs_created_at_idx" ON "admin_audit_logs"("created_at");
CREATE INDEX "admin_audit_logs_action_created_at_idx"
    ON "admin_audit_logs"("action", "created_at");
CREATE INDEX "admin_audit_logs_resource_type_resource_id_idx"
    ON "admin_audit_logs"("resource_type", "resource_id");
CREATE INDEX "activity_events_created_at_idx" ON "activity_events"("created_at");
CREATE INDEX "activity_events_event_type_created_at_idx"
    ON "activity_events"("event_type", "created_at");

ALTER TABLE "announcements"
    ADD CONSTRAINT "announcements_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "announcement_acknowledgements"
    ADD CONSTRAINT "announcement_acknowledgements_announcement_id_fkey"
    FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "announcement_acknowledgements"
    ADD CONSTRAINT "announcement_acknowledgements_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "banners"
    ADD CONSTRAINT "banners_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_settings"
    ADD CONSTRAINT "maintenance_settings_updated_by_user_id_fkey"
    FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "marketplace_settings"
    ADD CONSTRAINT "marketplace_settings_updated_by_user_id_fkey"
    FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "dashboard_preferences"
    ADD CONSTRAINT "dashboard_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "analytics_exports"
    ADD CONSTRAINT "analytics_exports_requested_by_user_id_fkey"
    FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admin_audit_logs"
    ADD CONSTRAINT "admin_audit_logs_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "activity_events"
    ADD CONSTRAINT "activity_events_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
