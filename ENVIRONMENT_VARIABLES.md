# Backend Environment Variables

This is a variable inventory. Exact names must match the implementation
and deployment configuration.

## Core

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Runtime environment |
| `PORT` | API listening port |
| `API_PREFIX` | API prefix, normally `api/v1` |
| `DATABASE_URL` | PostgreSQL connection string |
| `SUPER_ADMIN_FIREBASE_UID` | Firebase UID granted the Super Admin role |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |

## Firebase

| Variable | Purpose |
| --- | --- |
| `FIREBASE_PROJECT_ID` | Firebase project ID |

The API initializes Firebase Admin with Application Default Credentials.
Use the hosting platform's workload identity or secure credential
configuration; the API does not read `FIREBASE_CLIENT_EMAIL` or
`FIREBASE_PRIVATE_KEY`.

## Cloudinary

  Variable                  Purpose
  ------------------------- ------------------------
  `CLOUDINARY_CLOUD_NAME`   Cloudinary account
  `CLOUDINARY_API_KEY`      Server-side API key
  `CLOUDINARY_API_SECRET`   Server-side API secret

## Security and operations

-   `FIREBASE_AUTH_EMULATOR_HOST` is for local development only.
-   `SA_EMAIL` and `SA_PWD` are for the local demo seed only.

## Rules

-   Keep `.env` files out of Git.
-   Commit `.env.example` with placeholders only.
-   Production startup requires `DATABASE_URL`, `FIREBASE_PROJECT_ID`,
    `SUPER_ADMIN_FIREBASE_UID`, all three Cloudinary settings, and
    `CORS_ORIGINS`.
-   Production validation rejects Firebase demo project IDs, the local seed
    Super Admin UID, Firebase Auth emulator configuration, loopback database
    hosts, and CORS origins that are not public HTTPS origins.
-   `DATABASE_URL` is required in production. Development defaults to a
    local PostgreSQL connection; the value in `.env.example` is never for
    production.
-   Validate required configuration at startup.
-   Never expose backend secrets to the frontend.
-   Rotate compromised secrets immediately.
-   Redis, Meilisearch, configurable rate limits, and external error
    monitoring are not currently wired into the API; do not make them
    deployment prerequisites until implemented.
