CREATE TYPE "NotificationCategory" AS ENUM (
    'ORDER',
    'PAYMENT',
    'SECURITY',
    'SUPPORT',
    'MARKETING',
    'SYSTEM'
);

CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_user_id" UUID NOT NULL,
    "category" "NotificationCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_critical" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notification_preferences" (
    "user_id" UUID NOT NULL,
    "order_updates_enabled" BOOLEAN NOT NULL DEFAULT true,
    "payment_updates_enabled" BOOLEAN NOT NULL DEFAULT true,
    "security_alerts_enabled" BOOLEAN NOT NULL DEFAULT true,
    "support_updates_enabled" BOOLEAN NOT NULL DEFAULT true,
    "marketing_enabled" BOOLEAN NOT NULL DEFAULT true,
    "system_updates_enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id")
);

CREATE INDEX "notifications_recipient_user_id_created_at_idx"
    ON "notifications"("recipient_user_id", "created_at");
CREATE INDEX "notifications_recipient_user_id_read_at_expires_at_idx"
    ON "notifications"("recipient_user_id", "read_at", "expires_at");
CREATE INDEX "notifications_expires_at_idx"
    ON "notifications"("expires_at");

ALTER TABLE "notifications"
    ADD CONSTRAINT "notifications_recipient_user_id_fkey"
    FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_preferences"
    ADD CONSTRAINT "notification_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
