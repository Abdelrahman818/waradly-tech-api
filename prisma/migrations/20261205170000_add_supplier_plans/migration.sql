CREATE TYPE "SubscriptionRequestStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'CANCELLED'
);

CREATE TYPE "SupplierSubscriptionStatus" AS ENUM (
    'ACTIVE',
    'EXPIRED',
    'CANCELLED'
);

CREATE TABLE "supplier_plans" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "duration_days" INTEGER NOT NULL,
    "product_limit" INTEGER,
    "supports_bulk_import" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_plans_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "supplier_subscription_requests" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "price_at_request" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "duration_days" INTEGER NOT NULL,
    "product_limit" INTEGER,
    "supports_bulk_import" BOOLEAN NOT NULL,
    "status" "SubscriptionRequestStatus" NOT NULL DEFAULT 'PENDING',
    "review_reason" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_subscription_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "supplier_subscriptions" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "status" "SupplierSubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "plan_name_snapshot" TEXT NOT NULL,
    "product_limit" INTEGER,
    "supports_bulk_import" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "supplier_plans_is_active_sort_order_idx"
    ON "supplier_plans"("is_active", "sort_order");

CREATE INDEX "supplier_subscription_requests_supplier_id_status_created_at_idx"
    ON "supplier_subscription_requests"("supplier_id", "status", "created_at");

CREATE UNIQUE INDEX "supplier_subscriptions_request_id_key"
    ON "supplier_subscriptions"("request_id");

CREATE INDEX "supplier_subscriptions_supplier_id_status_ends_at_idx"
    ON "supplier_subscriptions"("supplier_id", "status", "ends_at");

ALTER TABLE "supplier_subscription_requests"
    ADD CONSTRAINT "supplier_subscription_requests_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_subscription_requests"
    ADD CONSTRAINT "supplier_subscription_requests_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "supplier_plans"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_subscriptions"
    ADD CONSTRAINT "supplier_subscriptions_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_subscriptions"
    ADD CONSTRAINT "supplier_subscriptions_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "supplier_plans"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_subscriptions"
    ADD CONSTRAINT "supplier_subscriptions_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "supplier_subscription_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
