WITH free_plan AS (
    SELECT
        "id",
        "name",
        "price",
        "currency",
        "duration_days",
        "product_limit",
        "supports_bulk_import"
    FROM "supplier_plans"
    WHERE lower("name") = 'free'
      AND "price" = 0
      AND "duration_days" IS NULL
      AND "is_active" = true
    ORDER BY "sort_order", "created_at", "id"
    LIMIT 1
),
eligible_suppliers AS (
    SELECT
        supplier."id" AS "supplier_id",
        plan."id" AS "plan_id",
        plan."name" AS "plan_name",
        plan."price",
        plan."currency",
        plan."duration_days",
        plan."product_limit",
        plan."supports_bulk_import"
    FROM "suppliers" AS supplier
    CROSS JOIN free_plan AS plan
    WHERE supplier."status" = 'APPROVED'
      AND NOT EXISTS (
          SELECT 1
          FROM "supplier_subscriptions" AS subscription
          WHERE subscription."supplier_id" = supplier."id"
            AND subscription."status" = 'ACTIVE'
            AND subscription."starts_at" <= CURRENT_TIMESTAMP
            AND (
                subscription."ends_at" IS NULL
                OR subscription."ends_at" > CURRENT_TIMESTAMP
            )
      )
),
new_requests AS (
    INSERT INTO "supplier_subscription_requests" (
        "id",
        "supplier_id",
        "plan_id",
        "plan_name_at_request",
        "price_at_request",
        "currency",
        "duration_days",
        "product_limit",
        "supports_bulk_import",
        "status",
        "reviewed_at",
        "review_reason",
        "created_at",
        "updated_at"
    )
    SELECT
        gen_random_uuid(),
        eligible."supplier_id",
        eligible."plan_id",
        eligible."plan_name",
        eligible."price",
        eligible."currency",
        eligible."duration_days",
        eligible."product_limit",
        eligible."supports_bulk_import",
        'APPROVED',
        CURRENT_TIMESTAMP,
        'Activated during permanent Free plan rollout',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    FROM eligible_suppliers AS eligible
    RETURNING
        "id",
        "supplier_id",
        "plan_id",
        "plan_name_at_request",
        "product_limit",
        "supports_bulk_import"
)
INSERT INTO "supplier_subscriptions" (
    "id",
    "supplier_id",
    "plan_id",
    "request_id",
    "status",
    "starts_at",
    "ends_at",
    "plan_name_snapshot",
    "product_limit",
    "supports_bulk_import",
    "created_at",
    "updated_at"
)
SELECT
    gen_random_uuid(),
    request."supplier_id",
    request."plan_id",
    request."id",
    'ACTIVE',
    CURRENT_TIMESTAMP,
    NULL,
    request."plan_name_at_request",
    request."product_limit",
    request."supports_bulk_import",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM new_requests AS request;
