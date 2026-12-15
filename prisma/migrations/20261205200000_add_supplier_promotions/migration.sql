CREATE TYPE "ServicePaymentType" AS ENUM ('SUBSCRIPTION', 'PROMOTION');

CREATE TYPE "SupplierPromotionStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'ACTIVE',
    'CANCELLED'
);

ALTER TABLE "service_payment_requests"
    ALTER COLUMN "subscription_request_id" DROP NOT NULL,
    ADD COLUMN "payment_type" "ServicePaymentType" NOT NULL DEFAULT 'SUBSCRIPTION',
    ADD COLUMN "promotion_id" UUID;

CREATE TABLE "supplier_promotions" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "renewal_of_id" UUID,
    "status" "SupplierPromotionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_reason" TEXT,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_promotions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "supplier_promotions_schedule_check"
        CHECK (
            ("starts_at" IS NULL AND "ends_at" IS NULL)
            OR (
                "starts_at" IS NOT NULL
                AND "ends_at" IS NOT NULL
                AND "ends_at" > "starts_at"
            )
        ),
    CONSTRAINT "supplier_promotions_active_schedule_check"
        CHECK ("status" <> 'ACTIVE' OR "starts_at" IS NOT NULL)
);

CREATE INDEX "service_payment_requests_promotion_id_status_idx"
    ON "service_payment_requests"("promotion_id", "status");

CREATE INDEX "supplier_promotions_supplier_id_status_created_at_idx"
    ON "supplier_promotions"("supplier_id", "status", "created_at");

CREATE INDEX "supplier_promotions_product_id_status_ends_at_idx"
    ON "supplier_promotions"("product_id", "status", "ends_at");

CREATE UNIQUE INDEX "supplier_promotions_open_product_key"
    ON "supplier_promotions"("product_id")
    WHERE "status" IN ('PENDING', 'APPROVED');

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_target_check"
    CHECK (
        (
            "payment_type" = 'SUBSCRIPTION'
            AND "subscription_request_id" IS NOT NULL
            AND "promotion_id" IS NULL
        )
        OR (
            "payment_type" = 'PROMOTION'
            AND "subscription_request_id" IS NULL
            AND "promotion_id" IS NOT NULL
        )
    );

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_promotion_id_fkey"
    FOREIGN KEY ("promotion_id") REFERENCES "supplier_promotions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_promotions"
    ADD CONSTRAINT "supplier_promotions_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_promotions"
    ADD CONSTRAINT "supplier_promotions_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_promotions"
    ADD CONSTRAINT "supplier_promotions_renewal_of_id_fkey"
    FOREIGN KEY ("renewal_of_id") REFERENCES "supplier_promotions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_promotions"
    ADD CONSTRAINT "supplier_promotions_reviewed_by_user_id_fkey"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
