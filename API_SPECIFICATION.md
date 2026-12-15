# WaradlyTech API Specification

## Status

This file is the location and governance note for the machine-readable
API specification. It is not itself the generated OpenAPI document.
The method-level full-platform target contract is tracked in
[`API_ROUTE_MATRIX.md`](./API_ROUTE_MATRIX.md); routes not implemented yet
must remain marked as planned and must not be advertised as available in
generated OpenAPI.

## Authoritative artifact

Generate the OpenAPI JSON/YAML from the running NestJS application and
publish it as a build artifact or versioned file, for example:

- `openapi.json`
- `openapi.yaml`

The development Swagger UI may be exposed at `/api/docs`.

## Requirements

The generated specification must include:

- `/api/v1` route paths and HTTP methods.
- Request DTO schemas and required fields.
- Response DTO schemas.
- Authentication schemes for Firebase bearer tokens.
- Role/permission requirements where they can be represented.
- Pagination, filtering, and sorting parameters.
- Standard error responses.
- Multipart upload behavior.
- Enum definitions and date/monetary formats.

## Implemented catalog routes

The health routes are `GET /api/v1/health` (process liveness) and
`GET /api/v1/health/ready` (database readiness).

The initial catalog API is read-only and public:

- `GET /api/v1/homepage` returns active category/brand sections and current
  published products.
- `GET /api/v1/search/suggestions?query=...` returns published product and
  approved supplier suggestions.
- `GET /api/v1/products` supports `page`, `pageSize` (maximum 100),
  `category`, `brand`, `supplier`, `condition`, `minPrice`, `maxPrice`,
  `search`, and `sort` (`newest`, `price_asc`, `price_desc`, `name`).
- `GET /api/v1/products/{slug}` returns a published product only.
- `GET /api/v1/products/compare?ids=...` compares two or three published
  products from one category.
- `GET /api/v1/categories` returns active categories.
- `GET /api/v1/categories/{slug}` returns an active category with products.
- `GET /api/v1/categories/{slug}/specification-fields` returns the fields
  suppliers use when creating products.
- `GET /api/v1/brands` returns approved brands.
- `GET /api/v1/brands/{slug}` returns an approved brand with products.
- `GET /api/v1/suppliers` and `GET /api/v1/suppliers/{username}` return
  approved public supplier profiles without private contact details.
- `GET /api/v1/suppliers/{username}/products` returns that supplier's
  published products only.
  Product, category, brand, and supplier list routes accept `page` (maximum
  1,000,000) and `pageSize` (maximum 100), and return pagination details in
  `meta`.
  Supplier phone numbers are exposed only during active verification.
  Supplier locations are exposed only during active verification or an
  active paid subscription. Product `rating` and `reviewCount` values are
  aggregated from visible reviews.

Product listing responses place pagination values (`page`, `pageSize`,
`total`, `totalPages`) in `meta`. All catalog data comes from PostgreSQL;
there is no synthetic fallback when the database is unavailable.

## Additional implemented routes

The API now also implements Firebase-authenticated:

- `GET /api/v1/auth/me` to resolve the current application user, including
  `isSuperAdmin` for client-side role-aware post-login routing.
- `PATCH /api/v1/users/me` to update the display name and language.
- `DELETE /api/v1/users/me` to close the account and clear profile PII while
  retaining order history.
- `GET /api/v1/customers/me` and `PATCH /api/v1/customers/me` for the
  authenticated customer's delivery profile.
- The Super Admin bootstrap recognizes only the Firebase UID configured in
  `SUPER_ADMIN_FIREBASE_UID`; production startup requires this setting.
- `POST /api/v1/suppliers/applications`, `GET/PATCH
/api/v1/supplier/application`, and `GET/PATCH /api/v1/supplier/profile`.
  Applications can be edited only while pending, rejected applicants may
  reapply, and profile updates require an approved supplier.
- Supplier product list/create/detail/update/visibility/removal routes are
  available under `/api/v1/supplier/products`. Product creation is draft-only;
  product specifications are validated against Admin-configured category
  fields. Publishing checks for a current subscription and enforces its
  product limit. The seeded Free plan has no expiry and allows 10 products.
  It is shown as selected while a supplier application is pending and is
  activated automatically when Admin approves the supplier. Paid plans are
  activated only after manual payment review approves the associated payment
  request.
- `GET /api/v1/plans` lists only plans explicitly activated by Admin. Admin
  plan management is available under `/api/v1/admin/plans`; plans default to
  inactive and are safely deactivated instead of deleted when referenced.
  A null plan duration means the plan does not expire; paid plans must have a
  finite duration.
- Supplier subscription read/request/history/cancel routes are available
  under `/api/v1/supplier/subscription` and
  `/api/v1/supplier/subscription-requests`. Requests capture a snapshot of
  their plan terms and remain pending until an associated payment is approved.
- Admin supplier-subscription list/detail routes are available under
  `/api/v1/admin/supplier-subscriptions`.
- Suppliers can create/list manual service payment requests for subscriptions,
  approved promotions, and identity verification and attach
  private Cloudinary proof uploads under
  `/api/v1/supplier/service-payment-requests`. Admin payment detail responses
  issue a five-minute private proof URL; the decision route records reviewer,
  timestamp, and rejection reason. Creation accepts exactly one of
  `subscriptionRequestId`, `promotionId`, or `verificationId`. Subscription
  payments activate captured plan terms; approved promotion payments schedule
  a seven-day placement after any current term; approved verification payments
  activate the badge for one calendar month.
- Suppliers can submit and view National ID verification requests under
  `/api/v1/supplier/verifications`, attaching an unused private
  `verification_document` asset. Admins can list, inspect, review, access the
  private document through a five-minute signed URL, and revoke an approved
  verification under `/api/v1/admin/verifications`. Approval updates the
  identity-review status independently of business-application status; it does
  not activate the paid verification badge. After identity approval, the
  supplier can submit a private payment proof for EGP 100/month. Finance
  approval activates the badge; revocation immediately clears it. Public
  supplier/product responses calculate badge state against the paid expiry.
  Admin verification review requires `verification.review`; payment review
  requires `finance.manage`.
- Suppliers can request, list, inspect, renew, and cancel pending featured
  product promotions under `/api/v1/supplier/promotions`. A promotion requires
  a published product and Marketing approval before the supplier can submit
  payment proof. Pricing is fixed at EGP 350 for seven days per product;
  Finance approval is separate and schedules the paid period. Admin promotion
  review is available under `/api/v1/admin/promotions`. Public product
  responses include `isSponsored`, which is true only during the paid period.
  Admin promotion review requires `marketing.manage`.
- Super Admin can manage Admin roles, accounts, and permissions under
  `/api/v1/admin/roles`, `/api/v1/admin/accounts`, and
  `/api/v1/admin/permissions`. Role permission and account role collections
  are replaced with `PUT`; only Super Admin can manage role assignments.
  Protected feature Admin routes check assigned permissions, while Super
  Admin retains a bypass. Seeded permissions are `catalog.manage`,
  `products.moderate`, `suppliers.manage`, `users.manage`, `orders.manage`,
  `content.moderate`, `plans.manage`, `finance.manage`,
  `verification.review`, `marketing.manage`, `support.manage`,
  `settings.manage`, `analytics.read`, `audit.read`, and `activity.read`.
- Admins with `catalog.manage` can manage all categories and brands under
  `/api/v1/admin/categories` and `/api/v1/admin/brands`. The Admin category
  list includes inactive categories; brand lists include every review status.
  Categories cannot be deleted while they contain products, specification
  fields, or child categories, and brands cannot be deleted while assigned to
  products or approved suggestions. Admin-created brands default to approved.
- Approved suppliers can submit brand suggestions under
  `/api/v1/supplier/brand-suggestions`. Admins can list, approve, or reject
  them under `/api/v1/admin/brand-suggestions`; rejection requires a reason,
  and approval links the suggestion to a canonical approved brand.
- Category specification-field list/create/detail/update/delete routes are
  available under `/api/v1/admin/categories/:categoryId/specification-fields`
  and `/api/v1/admin/specification-fields`; they require `catalog.manage`.
- Product moderation routes are available under `/api/v1/admin/products` and
  require `products.moderate`. Moderators can hide published products, restore
  hidden products only when the supplier has an active plan and capacity, or
  soft-remove a product while preserving order history.
- Admin supplier, user, and customer listings/details are available under
  `/api/v1/admin/suppliers`, `/api/v1/admin/users`, and
  `/api/v1/admin/customers`. Supplier status changes require `suppliers.manage`;
  user/customer management requires `users.manage`. Closed accounts and the
  Super Admin account cannot be reactivated or suspended through user-status
  management.
- Admin plan management requires `plans.manage`.
- `POST /api/v1/media/upload-signatures` for user-scoped signed Cloudinary
  uploads. Verification documents use Cloudinary's authenticated delivery
  type; the API secret is never returned to clients.
- `POST /api/v1/media/assets` verifies a completed Cloudinary upload and
  registers its metadata. `GET` and `DELETE /api/v1/media/assets/:assetId`
  are restricted to the uploading user; assets already attached to product
  images, payment requests, or supplier verifications cannot be deleted.
  Private verification uploads never expose a public delivery URL.
- `POST /api/v1/cart`, `GET /api/v1/cart`, cart item add/update/remove/clear,
  and `POST /api/v1/cart/merge`. Every cart endpoint requires an active
  Firebase-authenticated account; guest cart creation is disabled. Cart
  actions validate product publication, supplier approval, and available
  quantity without reserving inventory.
- `POST /api/v1/checkouts/quote` and `POST /api/v1/checkouts` for COD
  checkout; both require Firebase authentication and provide scoped
  idempotency, price confirmation, stock revalidation, and transactional
  one-order-per-supplier creation with immutable snapshots.
- `GET /api/v1/checkouts/:checkoutNumber` and its `/receipt` status endpoint
  for authenticated checkout owners.
- Customer order list/detail, cancellation, delivery confirmation, and
  receipt-status routes under `/api/v1/orders`; supplier-owned order list,
  detail, read, and sequential status transitions under
  `/api/v1/supplier/orders`.
- Admin order list/detail and cancellation follow-up are available under
  `/api/v1/admin/orders` with `orders.manage`. Follow-up clears the review
  flag and appends an actor-attributed history note without changing order
  status.
- Reviews, product questions, supplier replies, and customer wishlists are
  implemented under the routes in `API_ROUTE_MATRIX.md`. Reviews require a
  delivered purchase and are editable by their owner for 30 days; public
  reads return visible content for currently public products. Content
  moderators can list reviews/questions and change visibility under
  `/api/v1/admin` with `content.moderate`.
- In-app notifications and category preferences are available under
  `/api/v1/notifications` and `/api/v1/notification-preferences`. Order
  status/cancellation and manual service-payment decisions notify their
  account owner. Critical notices bypass category preferences; notifications
  expire after 30 days and are purged by the background retention task.
- User support tickets and the permission-protected Admin queue are available
  under `/api/v1/support/tickets` and `/api/v1/admin/support/tickets`.
  Ticket attachments must be registered private Cloudinary assets with the
  `support_attachment` purpose; authorized ticket readers receive short-lived
  download URLs.
- Order disputes and their Admin queue are available under `/api/v1/disputes`
  and `/api/v1/admin/disputes`. Only customer/supplier participants can open
  disputes; each order may have one dispute, and Admin decisions are recorded
  with an outcome and resolution.
- Content reports and their moderation queue are available under
  `/api/v1/reports` and `/api/v1/admin/reports`. Reports can target currently
  public content and include private `report_evidence` uploads; report
  completion requires an Admin resolution note.
- Guest order lookup by order number and phone, followed by token-protected
  tracking, cancellation, delivery confirmation, and receipt-status routes
  under `/api/v1/guest/orders`. Guest access tokens are hashed and expire
  after seven days. Lookup is rate limited.
- Signed-in customers can track orders through the owned-order detail route;
  the storefront uses the guest token flow only when no account is signed in.

Receipt endpoints return immutable order, customer, delivery, and line-item
snapshot data for a frontend HTML receipt with a browser print/save-as-PDF
action. The API does not generate or store receipt PDFs.

Platform operations are available under the public, `/admin`, and `/supplier`
routes in the matrix. This includes announcements and acknowledgements,
maintenance status and settings, banners, marketplace settings, per-user
dashboard preferences, Admin and plan-entitled supplier analytics, short-lived
CSV exports, audit logs, and activity events. Announcement, banner, and
marketplace/maintenance setting changes write audit and activity records
transactionally. Supplier product bulk import uses
`POST /api/v1/supplier/products/import` with up to 100 product drafts,
requires an active subscription with bulk import enabled, and stores a
row-by-row result available from
`GET /api/v1/supplier/products/imports/:importId`. Valid drafts and the import
report are committed together; invalid domain rows are reported without
discarding other valid rows.

Authenticated customer and supplier routes require `FIREBASE_PROJECT_ID`
and a valid Firebase ID token in the `Authorization: Bearer <token>` header.
Cart and checkout routes require a Firebase bearer token. Guest order routes
remain available for existing guest orders and use their respective limited
access credentials. Firebase sign-in itself remains client-side. See
`API_ROUTE_MATRIX.md` for the full
target contract; domains not listed as implemented above remain planned.
Media routes additionally require all three `CLOUDINARY_*` settings. Public
catalog and homepage listings give active paid placements priority and rotate
their order hourly so eligible sponsored products receive fair exposure.

## Frontend synchronization

The published machine-readable artifact is `openapi.json`. Rebuild it with
`npm run openapi:export`; generate frontend TypeScript types from that artifact
and do not hand-maintain conflicting duplicate schemas.

## Change control

Any breaking API change must update: 1. NestJS DTOs/controllers. 2.
Generated OpenAPI artifact. 3. Frontend generated types. 4.
`API_INTEGRATION_GUIDE.md`. 5. Relevant tests.
