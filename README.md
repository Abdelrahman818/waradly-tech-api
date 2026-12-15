# WaradlyTech API

NestJS REST API for the WaradlyTech marketplace.

## Development

Requirements: Node.js 20+, npm, and PostgreSQL.

```powershell
npm ci
Copy-Item .env.example .env
npm run prisma:generate
npm run prisma:migrate:dev
npm run firebase:auth
```

In another terminal:

```powershell
npm run prisma:seed
npm run start:dev
```

The API listens on `http://localhost:8000` by default.
The Auth Emulator listens on `http://127.0.0.1:9099` and persists its local
accounts under `.firebase/emulator-data`. The seed command creates synthetic,
local-only customer, supplier, category, brand, product, and Super Admin
records. It requires a loopback PostgreSQL database and Auth Emulator and
refuses to run in production. The Super Admin test email/password are read from
the ignored `.env` file; never reuse them outside local development.

The local Super Admin uses Firebase Auth Emulator credentials configured by
`SA_EMAIL` and `SA_PWD`. The database identity is pinned by
`SUPER_ADMIN_FIREBASE_UID`. Frontend local sign-in can use the emulator by
setting `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099` in
`frontend/.env.local`.

## Implemented endpoints

- `GET /api/v1/health` — API liveness check.
- `GET /api/v1/health/ready` — API and PostgreSQL readiness check.
- `GET /api/v1/auth/me` — resolve the current Firebase-authenticated user.
- `PATCH /api/v1/users/me` and `DELETE /api/v1/users/me` — update or close
  the current account.
- `GET /api/v1/customers/me` and `PATCH /api/v1/customers/me` — read/update
  the current customer's delivery profile.
- `POST /api/v1/media/upload-signatures` — create a user-scoped signed
  Cloudinary upload request.
- `GET /api/v1/products` — published product listings with pagination,
  category/brand/supplier/condition/price filters, search, and sorting.
- `GET /api/v1/products/:slug` — published product details.
- `GET /api/v1/categories` — active categories.
- `GET /api/v1/brands` — approved brands.
- `GET /api/v1/suppliers` — approved supplier profiles.
- `GET /api/v1/suppliers/:username` — approved supplier details.
- `/api/docs` — Swagger UI and generated OpenAPI document.

Global request validation rejects unknown DTO fields. API errors use the
standard error envelope defined in the frontend integration guide.
Catalog data is served from PostgreSQL through Prisma; catalog routes do
not return fixture data when the database is unavailable.
Protected routes require a Firebase ID token and a configured
`FIREBASE_PROJECT_ID`. Firebase sign-in is performed by the client.
Signed media uploads require `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
and `CLOUDINARY_API_SECRET`; the secret remains server-side and verification
documents use authenticated delivery.

## Verification

```powershell
npm run lint
npm run typecheck
npm test
npm run test:e2e
```

Unit and HTTP e2e tests use a mocked Prisma provider. For a database-backed
smoke test, run the migration and seed commands above, then request
`/api/v1/products` and `/api/v1/products/local-managed-network-switch`.

The API currently has a NestJS foundation, public read-only catalog, and
authenticated identity/customer-profile routes. The full target contract is
listed in `API_ROUTE_MATRIX.md`; supplier writes, marketplace transactions,
commercial workflows, engagement, support, and admin routes remain planned.
