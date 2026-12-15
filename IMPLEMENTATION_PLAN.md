# Backend Implementation Plan

## 1. Objective

Implement the WaradlyTech REST API as a NestJS modular monolith with
PostgreSQL as the source of truth.

## 2. Stack

-   NestJS and TypeScript.
-   PostgreSQL and Prisma.
-   Firebase Authentication; NestJS verifies Firebase ID tokens.
-   Redis and BullMQ for caching and background jobs.
-   Meilisearch for catalog search.
-   Cloudinary for media.
-   Swagger/OpenAPI for the API contract.
-   Jest and Supertest for unit/integration tests; k6 for load testing.

## 3. Architecture

Use a modular monolith. Suggested domains:

-   Auth and users.
-   Customers and suppliers.
-   Catalog: products, categories, brands, specification definitions.
-   Cart and checkout.
-   Orders and receipts.
-   Reviews and Q&A.
-   Subscriptions, verification, and promotions.
-   Notifications.
-   Support, disputes, and reports.
-   Media.
-   Analytics.
-   Admin and platform settings.

Do not create an inventory-management subsystem. Supplier-entered
product quantity is stored and checked for ordering; there are no stock
reservations, automatic deductions, low-stock alerts, or inventory
forecasting.

## 4. API standards

-   Prefix: `/api/v1`.
-   REST JSON.
-   DTO validation and consistent error responses.
-   Pagination, filtering, and sorting.
-   Firebase token verification.
-   RBAC plus resource ownership checks.
-   Swagger/OpenAPI generated from controllers and DTOs.
-   Rate limiting, CORS allowlist, Helmet, and secure headers.

## 5. Data integrity

-   Use relational constraints and transactions for checkout/order
    creation.
-   Store immutable order-item and delivery snapshots.
-   Use idempotency for checkout creation.
-   Keep COD payment state separate from order delivery state.
-   Do not calculate taxes or platform shipping fees initially.
-   Preserve order history when products or accounts are
    removed/anonymized.

## 6. Search and media

-   PostgreSQL is authoritative; synchronize searchable records to
    Meilisearch through retryable background jobs.
-   Use Cloudinary authorized uploads.
-   Store secure asset URL and public ID.
-   Restrict identity documents to private delivery and authorized Admin
    access.

## 7. Background jobs

Examples: - Subscription expiration and grace-period processing. -
Promotion activation/expiration. - Notification retention cleanup after
30 days. - Search index synchronization. - PDF receipt generation. -
Export generation. - Scheduled announcement activation/expiration.

## 8. Security

-   Verify Firebase tokens on every protected request.
-   Enforce permissions and ownership server-side.
-   Validate all inputs.
-   Rate-limit sensitive endpoints.
-   Protect private documents and secrets.
-   Record critical Admin actions.
-   Scan dependencies and test authorization boundaries.

## 9. Testing

-   Unit tests for domain services.
-   Integration tests for database and API behavior.
-   E2E tests for checkout, orders, supplier workflows, and Admin
    actions.
-   Load tests for search and checkout.
-   Security tests for authentication, authorization, input validation,
    and upload handling.

## 10. Delivery phases

1.  Foundation, configuration, database, auth, common infrastructure.
2.  Catalog, categories, brands, supplier profiles.
3.  Cart, checkout, orders, receipts.
4.  Customer and supplier workflows.
5.  Subscriptions, verification, promotions, manual payments.
6.  Reviews, Q&A, support, disputes, notifications.
7.  Admin, analytics, announcements, maintenance, real-time.
8.  Hardening, testing, backup/restore, deployment.

Phases organize development; they do not reduce the agreed full-platform
launch scope.
