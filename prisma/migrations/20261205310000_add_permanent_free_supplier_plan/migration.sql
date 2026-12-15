ALTER TABLE "supplier_plans"
    ALTER COLUMN "duration_days" DROP NOT NULL;

ALTER TABLE "supplier_subscription_requests"
    ALTER COLUMN "duration_days" DROP NOT NULL;

ALTER TABLE "supplier_subscriptions"
    ALTER COLUMN "ends_at" DROP NOT NULL;

UPDATE "supplier_plans"
SET
    "description" = 'Free supplier plan with up to 10 products',
    "price" = 0,
    "currency" = 'EGP',
    "duration_days" = NULL,
    "product_limit" = 10,
    "supports_bulk_import" = false,
    "is_active" = true,
    "sort_order" = 0,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "id" = (
    SELECT "id"
    FROM "supplier_plans"
    WHERE lower("name") = 'free'
    ORDER BY "created_at", "id"
    LIMIT 1
);

UPDATE "supplier_plans"
SET "is_active" = false, "updated_at" = CURRENT_TIMESTAMP
WHERE lower("name") = 'free'
  AND "id" <> (
      SELECT "id"
      FROM "supplier_plans"
      WHERE lower("name") = 'free'
      ORDER BY "created_at", "id"
      LIMIT 1
  );

INSERT INTO "supplier_plans" (
    "id",
    "name",
    "description",
    "price",
    "currency",
    "duration_days",
    "product_limit",
    "supports_bulk_import",
    "is_active",
    "sort_order",
    "created_at",
    "updated_at"
)
SELECT
    gen_random_uuid(),
    'Free',
    'Free supplier plan with up to 10 products',
    0,
    'EGP',
    NULL,
    10,
    false,
    true,
    0,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
WHERE NOT EXISTS (
    SELECT 1
    FROM "supplier_plans"
    WHERE lower("name") = 'free'
);
