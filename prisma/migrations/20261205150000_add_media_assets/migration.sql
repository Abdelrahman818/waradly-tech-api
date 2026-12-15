CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "public_id" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "delivery_type" TEXT NOT NULL,
    "secure_url" TEXT,
    "format" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "product_images"
    ADD COLUMN "asset_id" UUID;

CREATE UNIQUE INDEX "media_assets_public_id_key"
    ON "media_assets"("public_id");

CREATE UNIQUE INDEX "product_images_asset_id_key"
    ON "product_images"("asset_id");

CREATE INDEX "media_assets_owner_user_id_purpose_created_at_idx"
    ON "media_assets"("owner_user_id", "purpose", "created_at");

ALTER TABLE "media_assets"
    ADD CONSTRAINT "media_assets_owner_user_id_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "product_images"
    ADD CONSTRAINT "product_images_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "media_assets"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
