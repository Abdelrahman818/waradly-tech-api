# WaradlyTech System Architecture

## 1. High-level design

WaradlyTech is a multi-supplier IT hardware marketplace. The initial
architecture is a modular monolith backend and a single Next.js
frontend.

## 2. Components

-   Next.js frontend: storefront and role-based dashboards.
-   NestJS API: business logic and REST endpoints.
-   PostgreSQL: transactional source of truth.
-   Prisma: ORM and migrations.
-   Firebase Authentication: identity provider.
-   Redis/BullMQ: cache and background processing.
-   Meilisearch: product and supplier search index.
-   Cloudinary: product/profile media.
-   Vercel: frontend hosting.
-   Railway: backend hosting.

Production hosting for PostgreSQL, Redis, and Meilisearch must be
selected and documented before launch.

## 3. Request flow

1.  Browser requests frontend pages from Next.js.
2.  Frontend calls NestJS REST API.
3.  Protected calls include Firebase ID token.
4.  NestJS verifies token and resolves application user.
5.  Guards enforce role permissions and resource ownership.
6.  Domain services use Prisma/PostgreSQL.
7.  Background jobs handle asynchronous tasks.
8.  Search writes are synchronized to Meilisearch.
9.  Real-time events notify connected dashboards where supported.

## 4. Domain modules

Auth, users, customers, suppliers, catalog, cart, checkout, orders,
receipts, reviews, Q&A, subscriptions, verification, promotions,
notifications, support, disputes, reports, media, analytics, and admin.

## 5. Data ownership

PostgreSQL is authoritative. Meilisearch and Redis are
derived/supporting systems. Cloudinary stores media bytes; the
application stores asset references and ownership metadata.

## 6. Deployment topology

-   Frontend: Vercel.
-   Backend: Railway.
-   Database/cache/search: managed services selected and configured
    separately.
-   Secrets are stored in deployment environment settings, never
    committed.
-   CI runs quality checks before automatic production deployment.
-   Database migrations are controlled release steps and must complete
    safely before dependent backend code is activated.

## 7. Resilience

-   Health/readiness endpoints.
-   Structured logs and error monitoring.
-   Retryable background jobs.
-   Database backups and tested restoration.
-   Search reindex capability from PostgreSQL.
-   Documented rollback and incident procedures.
