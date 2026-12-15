-- CreateEnum
CREATE TYPE "SupplierProductImportStatus" AS ENUM ('COMPLETED', 'PARTIAL', 'FAILED');

-- CreateTable
CREATE TABLE "supplier_product_imports" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "requested_by_user_id" UUID NOT NULL,
    "status" "SupplierProductImportStatus" NOT NULL,
    "total_rows" INTEGER NOT NULL,
    "imported_rows" INTEGER NOT NULL,
    "failed_rows" INTEGER NOT NULL,
    "validation_report" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_product_imports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "supplier_product_imports_requested_by_user_id_created_at_idx" ON "supplier_product_imports"("requested_by_user_id", "created_at");

-- CreateIndex
CREATE INDEX "supplier_product_imports_supplier_id_created_at_idx" ON "supplier_product_imports"("supplier_id", "created_at");

-- AddForeignKey
ALTER TABLE "supplier_product_imports" ADD CONSTRAINT "supplier_product_imports_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_product_imports" ADD CONSTRAINT "supplier_product_imports_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

