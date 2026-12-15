# WaradlyTech Security Guide

## Authentication

-   Firebase Authentication is the identity provider.
-   Backend verifies Firebase ID tokens and resolves the application
    user.
-   Never accept client-provided user IDs as proof of identity.
-   Admin 2FA is optional under the current product decision; implement
    only through a supported Firebase MFA or separately reviewed secure
    flow.

## Authorization

-   Enforce role-based permissions and resource ownership on every
    protected endpoint.
-   Supplier users may access only their own supplier resources.
-   Customer users may access only their own private records.
-   Admin permissions are role-based.
-   Only Super Admin manages Admin accounts and role assignments.
-   Never rely on hidden frontend buttons as authorization.

## Input and application security

-   Validate DTOs and reject unexpected fields where appropriate.
-   Use parameterized database access through Prisma.
-   Apply rate limiting to authentication-adjacent, guest tracking,
    reporting, and sensitive actions.
-   Configure CORS allowlist, Helmet, secure headers, and TLS.
-   Protect against XSS, CSRF where applicable, injection, mass
    assignment, and insecure direct object references.
-   Validate uploaded file type, size, ownership, and intended resource.

## Sensitive information

-   Never expose National ID documents through public media URLs.
-   Restrict document access to authorized Admins.
-   Keep secrets in deployment secret stores.
-   Avoid sensitive values in logs and analytics.
-   Define retention/deletion policy for identity documents.

## Business security

-   Recalculate checkout totals on the server.
-   Validate current product quantity and price.
-   Use idempotency for checkout.
-   Protect guest order tracking with rate limits and generic errors.
-   Preserve audit history for critical Admin actions.

## Monitoring and assurance

-   Dependency vulnerability scanning.
-   Automated authorization tests.
-   OWASP-focused security testing.
-   Penetration testing before production launch.
-   Alerting for suspicious behavior and service failures.
-   Document incident response and recovery.
