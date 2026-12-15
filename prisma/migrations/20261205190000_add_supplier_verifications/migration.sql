CREATE TYPE "SupplierVerificationStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'REVOKED'
);

CREATE TABLE "supplier_verifications" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "document_asset_id" UUID NOT NULL,
    "document_type" TEXT NOT NULL,
    "status" "SupplierVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_reason" TEXT,
    "revoked_by_user_id" UUID,
    "revoked_at" TIMESTAMP(3),
    "revocation_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_verifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "supplier_verifications_document_asset_id_key"
    ON "supplier_verifications"("document_asset_id");

CREATE INDEX "supplier_verifications_supplier_id_created_at_idx"
    ON "supplier_verifications"("supplier_id", "created_at");

CREATE INDEX "supplier_verifications_status_created_at_idx"
    ON "supplier_verifications"("status", "created_at");

CREATE UNIQUE INDEX "supplier_verifications_open_supplier_key"
    ON "supplier_verifications"("supplier_id")
    WHERE "status" IN ('PENDING', 'APPROVED');

ALTER TABLE "supplier_verifications"
    ADD CONSTRAINT "supplier_verifications_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_verifications"
    ADD CONSTRAINT "supplier_verifications_document_asset_id_fkey"
    FOREIGN KEY ("document_asset_id") REFERENCES "media_assets"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_verifications"
    ADD CONSTRAINT "supplier_verifications_reviewed_by_user_id_fkey"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_verifications"
    ADD CONSTRAINT "supplier_verifications_revoked_by_user_id_fkey"
    FOREIGN KEY ("revoked_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
