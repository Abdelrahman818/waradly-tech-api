# Backend AI Agent Guide

## Mission

Implement the WaradlyTech backend in NestJS according to approved
requirements, business rules, database schema, and API contract.

## Mandatory rules

1.  Inspect existing modules and migrations before changing them.
2.  Use TypeScript strict mode and NestJS dependency-injection patterns.
3.  Use Prisma for database access; do not bypass constraints casually.
4.  Validate every external input with DTOs.
5.  Verify Firebase ID tokens on protected endpoints.
6.  Enforce RBAC and resource ownership in the backend.
7.  Never trust frontend prices, totals, roles, ownership, or
    availability.
8.  Use transactions for checkout and order splitting.
9.  Keep order snapshots immutable.
10. Generate and maintain Swagger/OpenAPI documentation.
11. Add tests for business rules and authorization.
12. Never log passwords, ID documents, tokens, or sensitive personal
    data.

## Business constraints

-   COD is the initial customer payment method.
-   No tax calculation or platform-calculated shipping fee initially.
-   No inventory-management subsystem or automatic stock
    deduction/reservation.
-   Suppliers manually maintain product quantity.
-   Checkout may create one supplier order per supplier.
-   Customer explicitly confirms delivery.
-   Supplier new-order notifications and supplier order unread state are
    separate.
-   Supplier services use admin-reviewed manual payment initially.
-   Preserve historical order and receipt data.

## Implementation workflow

1.  Read the relevant requirement and decision documents.
2.  Confirm route and DTO contract.
3.  Design schema/migration changes.
4.  Implement domain service and controller.
5.  Add authorization and validation.
6.  Add unit and integration tests.
7.  Update OpenAPI and documentation.
8.  Run lint, typecheck, tests, and migration checks.
9.  Report assumptions and unresolved decisions.

## Prohibited shortcuts

-   No direct trust in client-submitted totals.
-   No unguarded Admin endpoints.
-   No public identity-document URLs.
-   No hard deletion of historical order evidence.
-   No automatic delivery confirmation.
-   No silent changes to established business rules.
