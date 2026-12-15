CREATE TYPE "SpecificationFieldType" AS ENUM (
    'TEXT',
    'NUMBER',
    'BOOLEAN',
    'SELECT'
);

CREATE TABLE "category_specification_fields" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "type" "SpecificationFieldType" NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "options" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "category_specification_fields_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "category_specification_fields_category_id_key_key"
    ON "category_specification_fields"("category_id", "key");

CREATE INDEX "category_specification_fields_category_id_sort_order_idx"
    ON "category_specification_fields"("category_id", "sort_order");

ALTER TABLE "category_specification_fields"
    ADD CONSTRAINT "category_specification_fields_category_id_fkey"
    FOREIGN KEY ("category_id") REFERENCES "categories"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
