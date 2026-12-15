ALTER TABLE "service_payment_requests"
    DROP CONSTRAINT "service_payment_requests_target_check",
    ALTER COLUMN "payment_type" DROP DEFAULT;

ALTER TYPE "ServicePaymentType" RENAME TO "ServicePaymentType_old";

CREATE TYPE "ServicePaymentType" AS ENUM (
    'SUBSCRIPTION',
    'PROMOTION',
    'VERIFICATION'
);

ALTER TABLE "service_payment_requests"
    ALTER COLUMN "payment_type" TYPE "ServicePaymentType"
    USING "payment_type"::TEXT::"ServicePaymentType",
    ALTER COLUMN "payment_type" SET DEFAULT 'SUBSCRIPTION',
    ADD COLUMN "verification_id" UUID;

DROP TYPE "ServicePaymentType_old";

ALTER TABLE "suppliers"
    ADD COLUMN "verified_until" TIMESTAMP(3);

CREATE INDEX "service_payment_requests_verification_id_status_idx"
    ON "service_payment_requests"("verification_id", "status");

CREATE UNIQUE INDEX "service_payment_requests_pending_verification_key"
    ON "service_payment_requests"("verification_id")
    WHERE "status" = 'PENDING' AND "verification_id" IS NOT NULL;

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_verification_id_fkey"
    FOREIGN KEY ("verification_id") REFERENCES "supplier_verifications"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_payment_requests"
    ADD CONSTRAINT "service_payment_requests_target_check"
    CHECK (
        (
            "payment_type" = 'SUBSCRIPTION'
            AND "subscription_request_id" IS NOT NULL
            AND "promotion_id" IS NULL
            AND "verification_id" IS NULL
        )
        OR (
            "payment_type" = 'PROMOTION'
            AND "subscription_request_id" IS NULL
            AND "promotion_id" IS NOT NULL
            AND "verification_id" IS NULL
        )
        OR (
            "payment_type" = 'VERIFICATION'
            AND "subscription_request_id" IS NULL
            AND "promotion_id" IS NULL
            AND "verification_id" IS NOT NULL
        )
    );
