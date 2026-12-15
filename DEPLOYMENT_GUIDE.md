# WaradlyTech Backend Deployment Guide

## Hosting decisions

-   Frontend: Vercel.
-   Backend: Railway.
-   Media: Cloudinary.
-   Database: managed PostgreSQL with TLS, restricted network access, and
    automated backups.
-   Redis/BullMQ and Meilisearch are not currently integrated with the API;
    do not provision them as launch dependencies until those features are
    implemented.

## Environments

Maintain separate development, staging, and production configurations
where practical.

## Deployment sequence

1.  Provision managed PostgreSQL and configure TLS, backups, and access
    restrictions.
2.  Configure Firebase Authentication providers, authorized domains, and
    production identity credentials.
3.  Configure production Cloudinary credentials and upload restrictions.
4.  Set the required API environment variables in Railway; never copy
    development emulator credentials into production.
5.  Review and apply Prisma migrations with `npm run prisma:migrate:deploy`.
6.  Deploy the NestJS API on Node.js 22.
7.  Verify `/api/v1/health`, `/api/v1/health/ready`, and `/api/docs`.
8.  Configure the frontend API URL, admin URL, Firebase web configuration,
    and API CORS origins.
9.  Deploy the storefront and admin app.
10. Run authenticated smoke tests for login, catalog, cart, checkout,
    customer orders, supplier fulfillment, support, admin permissions,
    and image uploads.

## CI/CD

-   npm with package-lock and `npm ci`.
-   Production dependency audit, clean PostgreSQL migration, ESLint,
    typecheck, tests, and builds.
-   Automatic deployment from the production branch after checks pass.
-   Failed checks block deployment.
-   Keep rollback procedures for frontend and backend.
-   Do not run destructive database migrations automatically without
    review.

## Operations

-   Configure structured logs and monitoring.
-   Configure backup schedule and restoration tests.
-   Define RPO/RTO and recovery procedures.
-   Rotate secrets and restrict production access.
