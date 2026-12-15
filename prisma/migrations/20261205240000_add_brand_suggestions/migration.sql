CREATE TYPE "BrandSuggestionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "brand_suggestions" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo_url" TEXT,
    "status" "BrandSuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "review_reason" TEXT,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "approved_brand_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_suggestions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "brand_suggestions_status_created_at_idx"
    ON "brand_suggestions"("status", "created_at");
CREATE INDEX "brand_suggestions_supplier_id_created_at_idx"
    ON "brand_suggestions"("supplier_id", "created_at");
CREATE INDEX "brand_suggestions_approved_brand_id_idx"
    ON "brand_suggestions"("approved_brand_id");
CREATE UNIQUE INDEX "brand_suggestions_one_pending_per_supplier_slug_key"
    ON "brand_suggestions"("supplier_id", "slug")
    WHERE "status" = 'PENDING';

ALTER TABLE "brand_suggestions"
    ADD CONSTRAINT "brand_suggestions_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "brand_suggestions"
    ADD CONSTRAINT "brand_suggestions_reviewed_by_user_id_fkey"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "brand_suggestions"
    ADD CONSTRAINT "brand_suggestions_approved_brand_id_fkey"
    FOREIGN KEY ("approved_brand_id") REFERENCES "brands"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
