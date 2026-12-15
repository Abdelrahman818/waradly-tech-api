# Backend Testing Strategy

## Test levels

-   Unit: domain services, validators, permission rules, state
    transitions.
-   Integration: controllers/services with test PostgreSQL and
    external-service adapters.
-   E2E: API flows using HTTP requests and isolated test data.
-   Load: k6 tests for search, catalog listing, and checkout.
-   Security: authentication, authorization, upload, rate-limit, and
    input-validation tests.
-   Regression: run critical business journeys for every release.

## Critical test scenarios

-   Firebase token verification and invalid-token rejection.
-   Customer/supplier capability combinations.
-   Admin role and resource ownership enforcement.
-   Product listing limits and category-specific specifications.
-   Manual quantity availability checks without inventory management.
-   Guest and authenticated carts.
-   Price change confirmation.
-   Multi-supplier checkout transaction and idempotency.
-   Supplier order unread state.
-   Sequential order transitions and cancellation.
-   Customer delivery confirmation.
-   PDF platform receipts and immutable snapshots.
-   Subscription grace periods and downgrade limits.
-   Manual supplier-service payment approval/rejection.
-   Verification document access controls.
-   Promotion eligibility and expiry.
-   Review verified-purchase restrictions.
-   Notification 30-day retention.
-   Support/dispute/report workflows.
-   Category/brand deletion constraints.
-   Customer anonymization and supplier suspension behavior.

## Test data

Use synthetic data only. Never copy production customer records or
identity documents into test environments.

## Release gate

CI must fail on lint, typecheck, migration validation, or required test
failures.
