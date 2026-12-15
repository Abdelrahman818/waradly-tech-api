CREATE TYPE "ServicePaymentStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED'
);

ALTER TABLE "supplier_subscription_requests"
    ADD COLUMN "plan_name_at_request" TEXT;

UPDATE "supplier_subscription_requests" AS request
SET "plan_name_at_request" = plan."name"
FROM "supplier_plans" AS plan
WHERE request."plan_id" = plan."id";

ALTER TABLE "supplier_subscription_requests"
    ALTER COLUMN "plan_name_at_request" SET NOT NULL;

CREATE TABLE "service_payment_requests" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "subscription_request_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "proof_asset_id" UUID,
    "status" "ServicePaymentStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_payment_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "service_payment_requests_proof_asset_id_key"
    ON "service_payment_requests"("proof_asset_id");

CREATE INDEX "service_payment_requests_supplier_id_status_created_at_idx"
    ON "service_payment_requests"("supplier_id", "status", "created_at");

CREATE INDEX "service_payment_requests_subscription_request_id_status_idx"
    ON "service_payment_requests"("subscription_request_id", "status");

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_subscription_request_id_fkey"
    FOREIGN KEY ("subscription_request_id")
    REFERENCES "supplier_subscription_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_proof_asset_id_fkey"
    FOREIGN KEY ("proof_asset_id") REFERENCES "media_assets"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_reviewed_by_user_id_fkey"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
