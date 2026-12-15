# WaradlyTech API Route Matrix

This is the method-level contract for the full-platform API. All paths are
relative to `/api/v1`. Unless marked public, routes require a Firebase ID
token and the documented capability, permission, and ownership checks.
`Admin` routes require the corresponding RBAC permission; only the Super
Admin may manage Admin accounts and role assignments.

An authenticated user may have both customer and supplier capabilities.
Supplier-only routes require an active supplier profile unless the route is
for an application. Admin permission labels in the tables map to these
stable permission keys:

| Label                          | Permission key        |
| ------------------------------ | --------------------- |
| Catalog permission             | `catalog.manage`      |
| Product moderation permission  | `products.moderate`   |
| Supplier-management permission | `suppliers.manage`    |
| User-management permission     | `users.manage`        |
| Order-management permission    | `orders.manage`       |
| Content-moderation permission  | `content.moderate`    |
| Plan-management permission     | `plans.manage`        |
| Finance permission             | `finance.manage`      |
| Verification-review permission | `verification.review` |
| Marketing permission           | `marketing.manage`    |
| Support permission             | `support.manage`      |
| Settings permission            | `settings.manage`     |
| Analytics permission           | `analytics.read`      |
| Audit-log permission           | `audit.read`          |
| Activity-feed permission       | `activity.read`       |

The matrix is the target contract, not a claim that every route is already
implemented. The current implementation status is summarized in
`API_SPECIFICATION.md`.

## Health and identity

| Method | Path            | Access                                             |
| ------ | --------------- | -------------------------------------------------- |
| GET    | `/health`       | Public                                             |
| GET    | `/health/ready` | Public                                             |
| GET    | `/auth/me`      | Authenticated                                      |
| PATCH  | `/users/me`     | Own account                                        |
| DELETE | `/users/me`     | Own account; close/anonymize under retention rules |
| GET    | `/customers/me` | Customer capability                                |
| PATCH  | `/customers/me` | Customer capability                                |

Firebase sign-up and sign-in happen in the client. The API verifies Firebase
ID tokens and provisions/resolves the application user; it never accepts
passwords or Admin self-registration.

## Public storefront and catalog

| Method | Path                                     | Access                                                                   |
| ------ | ---------------------------------------- | ------------------------------------------------------------------------ |
| GET    | `/homepage`                              | Public                                                                   |
| GET    | `/search/suggestions?query=...`          | Public; published products and approved suppliers only                   |
| GET    | `/products`                              | Public                                                                   |
| GET    | `/products/:slug`                        | Public; published products only                                          |
| GET    | `/products/compare?ids=...`              | Public; maximum three products in one category                           |
| GET    | `/categories`                            | Public                                                                   |
| GET    | `/categories/:slug`                      | Public                                                                   |
| GET    | `/categories/:slug/specification-fields` | Public                                                                   |
| GET    | `/brands`                                | Public; approved brands only                                             |
| GET    | `/brands/:slug`                          | Public; approved brands only                                             |
| GET    | `/suppliers`                             | Public; approved profiles only                                           |
| GET    | `/suppliers/:username`                   | Public; approved profile with only explicitly published contact channels |
| GET    | `/suppliers/:username/products`          | Public; published products only                                          |
| GET    | `/products/:productId/reviews`           | Public; visible reviews only                                             |
| GET    | `/products/:productId/questions`         | Public; visible questions only                                           |
| GET    | `/announcements`                         | Public; active announcements only                                        |
| GET    | `/maintenance`                           | Public; current maintenance status and public message                    |

## Supplier profile, products, and media

| Method | Path                                       | Access                                                                |
| ------ | ------------------------------------------ | --------------------------------------------------------------------- |
| POST   | `/suppliers/applications`                  | Authenticated user                                                    |
| GET    | `/supplier/application`                    | Applicant; own application status                                     |
| PATCH  | `/supplier/application`                    | Applicant; own pending application only                               |
| GET    | `/supplier/profile`                        | Supplier capability                                                   |
| PATCH  | `/supplier/profile`                        | Own supplier profile                                                  |
| GET    | `/supplier/products`                       | Own supplier products                                                 |
| POST   | `/supplier/products`                       | Own supplier profile and plan limits                                  |
| GET    | `/supplier/products/:productId`            | Own product                                                           |
| PATCH  | `/supplier/products/:productId`            | Own product                                                           |
| PATCH  | `/supplier/products/:productId/visibility` | Own product; enforce active-plan product limit                        |
| DELETE | `/supplier/products/:productId`            | Own product; preserve order history                                   |
| POST   | `/supplier/products/import`                | Own supplier; plan-entitled bulk import                               |
| GET    | `/supplier/products/imports/:importId`     | Import owner; status and validation report                            |
| POST   | `/media/upload-signatures`                 | Authenticated; purpose and ownership scoped                           |
| POST   | `/media/assets`                            | Authenticated uploader; register and verify a completed signed upload |
| GET    | `/media/assets/:assetId`                   | Asset owner or authorized Admin; metadata only                        |
| DELETE | `/media/assets/:assetId`                   | Asset owner or authorized Admin                                       |
| POST   | `/supplier/brand-suggestions`              | Own supplier profile                                                  |

Product creation validates category-specific specifications and 1–5 images.
Suppliers maintain quantity manually; there is no inventory subsystem.
The upload-signature route signs only server-selected folders, formats, and
delivery types. Identity documents use private/authenticated delivery and
must not be accessible through public asset URLs.

## Admin catalog and moderation

| Method | Path                                                 | Access                                               |
| ------ | ---------------------------------------------------- | ---------------------------------------------------- |
| POST   | `/admin/categories`                                  | Catalog permission                                   |
| GET    | `/admin/categories`                                  | Catalog permission; includes inactive categories     |
| GET    | `/admin/categories/:categoryId`                      | Catalog permission                                   |
| PATCH  | `/admin/categories/:categoryId`                      | Catalog permission                                   |
| DELETE | `/admin/categories/:categoryId`                      | Catalog permission; enforce usage constraints        |
| GET    | `/admin/categories/:categoryId/specification-fields` | Catalog permission                                   |
| POST   | `/admin/categories/:categoryId/specification-fields` | Catalog permission                                   |
| GET    | `/admin/specification-fields/:fieldId`               | Catalog permission                                   |
| PATCH  | `/admin/specification-fields/:fieldId`               | Catalog permission                                   |
| DELETE | `/admin/specification-fields/:fieldId`               | Catalog permission                                   |
| GET    | `/admin/brands`                                      | Catalog permission; includes pending/rejected brands |
| POST   | `/admin/brands`                                      | Catalog permission                                   |
| GET    | `/admin/brands/:brandId`                             | Catalog permission                                   |
| PATCH  | `/admin/brands/:brandId`                             | Catalog permission                                   |
| DELETE | `/admin/brands/:brandId`                             | Catalog permission; enforce usage constraints        |
| GET    | `/admin/brand-suggestions`                           | Catalog permission                                   |
| PATCH  | `/admin/brand-suggestions/:suggestionId`             | Catalog permission; approve/reject                   |
| GET    | `/admin/products`                                    | Product moderation permission                        |
| GET    | `/admin/products/:productId`                         | Product moderation permission                        |
| PATCH  | `/admin/products/:productId/moderation`              | Product moderation permission                        |
| GET    | `/admin/suppliers`                                   | Supplier-management permission                       |
| GET    | `/admin/suppliers/:supplierId`                       | Supplier-management permission                       |
| PATCH  | `/admin/suppliers/:supplierId/status`                | Supplier-management permission                       |
| GET    | `/admin/users`                                       | User-management permission                           |
| GET    | `/admin/users/:userId`                               | User-management permission                           |
| PATCH  | `/admin/users/:userId/status`                        | User-management permission                           |
| GET    | `/admin/customers`                                   | User-management permission                           |
| GET    | `/admin/customers/:userId`                           | User-management permission                           |

## Cart, checkout, and orders

| Method | Path                                               | Access                                                                        |
| ------ | -------------------------------------------------- | ----------------------------------------------------------------------------- |
| GET    | `/cart`                                            | Authenticated account owner                                                   |
| POST   | `/cart`                                            | Create or resolve authenticated account cart                                 |
| POST   | `/cart/items`                                      | Authenticated account cart owner                                              |
| PATCH  | `/cart/items/:itemId`                              | Authenticated account cart owner                                              |
| DELETE | `/cart/items/:itemId`                              | Authenticated account cart owner                                              |
| DELETE | `/cart/items`                                      | Authenticated account cart owner; clear cart                                  |
| POST   | `/cart/merge`                                      | Authenticated user; merge a previously created guest cart                    |
| POST   | `/checkouts/quote`                                 | Authenticated account cart owner; validate price and availability             |
| POST   | `/checkouts`                                       | Authenticated account cart owner; confirm changed prices                     |
| GET    | `/checkouts/:checkoutNumber`                       | Authenticated checkout owner                                                  |
| GET    | `/checkouts/:checkoutNumber/receipt`               | Authenticated checkout owner                                                  |
| POST   | `/guest/orders/lookup`                             | Guest; verify order number and contact phone, then issue limited order access |
| GET    | `/guest/orders/:orderNumber`                       | Guest with limited order access                                               |
| POST   | `/guest/orders/:orderNumber/cancellation-requests` | Guest with limited order access                                               |
| POST   | `/guest/orders/:orderNumber/confirm-delivery`      | Guest with limited order access                                               |
| GET    | `/guest/orders/:orderNumber/receipt`               | Guest with limited order access                                               |
| GET    | `/orders`                                          | Customer's own orders                                                         |
| GET    | `/orders/analytics`                                | Customer's own status and delivered spend                                     |
| GET    | `/orders/:orderNumber`                             | Customer owner                                                                |
| POST   | `/orders/:orderNumber/cancellation-requests`       | Customer owner                                                                |
| POST   | `/orders/:orderNumber/confirm-delivery`            | Customer owner                                                                |
| GET    | `/orders/:orderNumber/receipt`                     | Customer owner or authorized supplier                                         |
| GET    | `/supplier/orders`                                 | Own supplier orders                                                           |
| GET    | `/supplier/orders/:orderNumber`                    | Own supplier order                                                            |
| POST   | `/supplier/orders/:orderNumber/read`               | Own supplier order                                                            |
| PATCH  | `/supplier/orders/:orderNumber/status`             | Own supplier order; sequential transitions only                               |
| GET    | `/admin/orders`                                    | Order-management permission                                                   |
| GET    | `/admin/orders/:orderNumber`                       | Order-management permission                                                   |
| PATCH  | `/admin/orders/:orderNumber/review`                | Order-management permission; record follow-up without rewriting history       |

Checkout is COD only, creates one order per supplier transactionally, and
stores immutable product, price, customer, and delivery snapshots. Checkout
creation accepts an idempotency key. Cart and checkout routes require an
active Firebase-authenticated account; guest checkout is disabled. Previously
created guest carts may still be merged after sign-in. Guest order lookup must
verify the order number and phone without exposing unrelated orders.
Customer delivery confirmation is explicit; it is never automatic.

## Reviews, questions, and wishlists

| Method | Path                                      | Access                                  |
| ------ | ----------------------------------------- | --------------------------------------- |
| GET    | `/customers/me/reviews`                   | Authenticated customer; owned reviews   |
| GET    | `/customers/me/questions`                 | Authenticated customer; owned questions |
| GET    | `/supplier/reviews`                       | Approved supplier; own products         |
| GET    | `/supplier/questions`                     | Approved supplier; own products         |
| POST   | `/products/:productId/reviews`            | Customer with verified purchase         |
| PATCH  | `/reviews/:reviewId`                      | Review owner; within policy             |
| DELETE | `/reviews/:reviewId`                      | Review owner or moderation permission   |
| POST   | `/products/:productId/questions`          | Customer                                |
| PATCH  | `/questions/:questionId`                  | Question owner                          |
| DELETE | `/questions/:questionId`                  | Question owner or moderation permission |
| POST   | `/questions/:questionId/replies`          | Supplier who owns the product           |
| PATCH  | `/replies/:replyId`                       | Reply author                            |
| DELETE | `/replies/:replyId`                       | Reply author or moderation permission   |
| GET    | `/wishlist`                               | Customer                                |
| POST   | `/wishlist/items`                         | Customer                                |
| DELETE | `/wishlist/items/:productId`              | Customer                                |
| GET    | `/admin/reviews`                          | Content-moderation permission           |
| PATCH  | `/admin/reviews/:reviewId/moderation`     | Content-moderation permission           |
| GET    | `/admin/questions`                        | Content-moderation permission           |
| PATCH  | `/admin/questions/:questionId/moderation` | Content-moderation permission           |

Reviews require a delivered order containing the product, and each customer
may leave one review per product. Owners may edit visible reviews for 30 days
from creation. Questions do not require a purchase; only the product's
approved supplier may reply, once per question. Public reads include visible
content only, and wishlist entries are limited to currently public products.
Moderators may set content to visible, hidden, or removed.

## Supplier plans, verification, payments, and promotions

| Method | Path                                                   | Access                                                          |
| ------ | ------------------------------------------------------ | --------------------------------------------------------------- |
| GET    | `/plans`                                               | Public active plans                                             |
| GET    | `/supplier/subscription`                               | Own supplier                                                    |
| POST   | `/supplier/subscription-requests`                      | Own supplier                                                    |
| GET    | `/supplier/subscription-requests`                      | Own supplier                                                    |
| GET    | `/supplier/subscription-requests/:requestId`           | Own supplier                                                    |
| DELETE | `/supplier/subscription-requests/:requestId`           | Own pending request                                             |
| POST   | `/supplier/service-payment-requests`                   | Own supplier                                                    |
| POST   | `/supplier/service-payment-requests/:requestId/proof`  | Own supplier                                                    |
| GET    | `/supplier/service-payment-requests`                   | Own supplier                                                    |
| POST   | `/supplier/verifications`                              | Own supplier; private ID upload reference                       |
| GET    | `/supplier/verifications`                              | Own supplier                                                    |
| GET    | `/supplier/verifications/:verificationId`              | Own supplier                                                    |
| POST   | `/supplier/promotions`                                 | Own supplier                                                    |
| GET    | `/supplier/promotions`                                 | Own supplier                                                    |
| GET    | `/supplier/promotions/:promotionId`                    | Own supplier                                                    |
| POST   | `/supplier/promotions/:promotionId/renewals`           | Own supplier; new manual payment review required                |
| DELETE | `/supplier/promotions/:promotionId`                    | Own supplier; pending promotion only                            |
| GET    | `/admin/plans`                                         | Plan-management permission                                      |
| POST   | `/admin/plans`                                         | Plan-management permission                                      |
| GET    | `/admin/plans/:planId`                                 | Plan-management permission                                      |
| PATCH  | `/admin/plans/:planId`                                 | Plan-management permission                                      |
| DELETE | `/admin/plans/:planId`                                 | Plan-management permission; safe subscription handling          |
| GET    | `/admin/supplier-subscriptions`                        | Plan-management permission                                      |
| GET    | `/admin/supplier-subscriptions/:subscriptionId`        | Plan-management permission                                      |
| GET    | `/admin/service-payment-requests`                      | Finance permission                                              |
| GET    | `/admin/service-payment-requests/:requestId`           | Finance permission                                              |
| PATCH  | `/admin/service-payment-requests/:requestId/decision`  | Finance permission                                              |
| GET    | `/admin/verifications`                                 | Verification-review permission                                  |
| GET    | `/admin/verifications/:verificationId`                 | Verification-review permission; private document metadata only  |
| POST   | `/admin/verifications/:verificationId/document-access` | Verification-review permission; short-lived private access only |
| PATCH  | `/admin/verifications/:verificationId/decision`        | Verification-review permission                                  |
| PATCH  | `/admin/verifications/:verificationId/revocation`      | Verification-review permission; record reason and actor         |
| GET    | `/admin/promotions`                                    | Marketing permission                                            |
| GET    | `/admin/promotions/:promotionId`                       | Marketing permission                                            |
| PATCH  | `/admin/promotions/:promotionId/decision`              | Marketing permission                                            |

Service activation follows approved manual payment. Identity approval and
payment approval for supplier verification are separate decisions.

## Notifications, support, disputes, and reports

| Method | Path                                        | Access                                              |
| ------ | ------------------------------------------- | --------------------------------------------------- |
| GET    | `/notifications`                            | Authenticated user                                  |
| GET    | `/notifications/unread-count`               | Authenticated user                                  |
| PATCH  | `/notifications/:notificationId/read`       | Recipient                                           |
| PATCH  | `/notifications/read`                       | Recipient; mark all read                            |
| GET    | `/notification-preferences`                 | Authenticated user                                  |
| PATCH  | `/notification-preferences`                 | Authenticated user; critical notices remain enabled |
| GET    | `/support/tickets`                          | Ticket owner or support permission                  |
| POST   | `/support/tickets`                          | Authenticated user                                  |
| GET    | `/support/tickets/:ticketId`                | Ticket owner or support permission                  |
| POST   | `/support/tickets/:ticketId/messages`       | Ticket owner or support permission                  |
| POST   | `/support/tickets/:ticketId/attachments`    | Ticket owner or support permission                  |
| GET    | `/admin/support/tickets`                    | Support permission; paginated queue                 |
| GET    | `/admin/support/tickets/:ticketId`          | Support permission                                  |
| PATCH  | `/admin/support/tickets/:ticketId/status`   | Support permission                                  |
| POST   | `/admin/support/tickets/:ticketId/messages` | Support permission                                  |
| GET    | `/disputes`                                 | Customer/supplier participant or order permission   |
| POST   | `/orders/:orderNumber/disputes`             | Customer or supplier participant                    |
| GET    | `/disputes/:disputeId`                      | Participant or order permission                     |
| POST   | `/disputes/:disputeId/messages`             | Participant or order permission                     |
| POST   | `/disputes/:disputeId/evidence`             | Participant or order permission                     |
| GET    | `/admin/disputes`                           | Order-management permission; paginated queue        |
| GET    | `/admin/disputes/:disputeId`                | Order-management permission                         |
| PATCH  | `/admin/disputes/:disputeId/decision`       | Order-management permission                         |
| POST   | `/admin/disputes/:disputeId/messages`       | Order-management permission                         |
| POST   | `/reports`                                  | Authenticated user                                  |
| POST   | `/reports/:reportId/evidence`               | Reporter; append evidence to own report             |
| GET    | `/admin/reports`                            | Content-moderation permission                       |
| GET    | `/admin/reports/:reportId`                  | Content-moderation permission                       |
| PATCH  | `/admin/reports/:reportId`                  | Content-moderation permission                       |

Support tickets are private to the owner and support staff. Ticket messages
are disabled for the owner after resolution/closure until support reopens the
ticket. Attachments and dispute/report evidence must use privately uploaded
Cloudinary assets and are returned through short-lived download URLs.
Disputes are limited to one per order and may be opened by a registered
customer or the supplier after the order is confirmed. Admin decisions require
a resolution and preserve the conversation and evidence. Reports can target
currently public products, suppliers, reviews, or questions; a user may not
report their own content or submit a duplicate report for the same target.

## Admin platform operations

| Method | Path                                              | Access                                                                 |
| ------ | ------------------------------------------------- | ---------------------------------------------------------------------- |
| GET    | `/admin/roles`                                    | Super Admin                                                            |
| POST   | `/admin/roles`                                    | Super Admin                                                            |
| GET    | `/admin/roles/:roleId`                            | Super Admin                                                            |
| PATCH  | `/admin/roles/:roleId`                            | Super Admin                                                            |
| DELETE | `/admin/roles/:roleId`                            | Super Admin; safe assignment handling                                  |
| GET    | `/admin/permissions`                              | Super Admin                                                            |
| GET    | `/admin/roles/:roleId/permissions`                | Super Admin                                                            |
| PUT    | `/admin/roles/:roleId/permissions`                | Super Admin                                                            |
| POST   | `/admin/accounts`                                 | Super Admin                                                            |
| GET    | `/admin/accounts`                                 | Super Admin                                                            |
| GET    | `/admin/accounts/:userId`                         | Super Admin                                                            |
| PUT    | `/admin/accounts/:userId/roles`                   | Super Admin                                                            |
| GET    | `/admin/accounts/:userId/roles`                   | Super Admin                                                            |
| DELETE | `/admin/accounts/:userId/roles/:roleId`           | Super Admin                                                            |
| GET    | `/admin/announcements`                            | Marketing permission                                                   |
| POST   | `/admin/announcements`                            | Marketing permission                                                   |
| PATCH  | `/admin/announcements/:announcementId`            | Marketing permission                                                   |
| DELETE | `/admin/announcements/:announcementId`            | Marketing permission                                                   |
| POST   | `/announcements/:announcementId/acknowledgements` | Authenticated user                                                     |
| GET    | `/admin/banners`                                  | Marketing permission                                                   |
| POST   | `/admin/banners`                                  | Marketing permission                                                   |
| PATCH  | `/admin/banners/:bannerId`                        | Marketing permission                                                   |
| DELETE | `/admin/banners/:bannerId`                        | Marketing permission                                                   |
| GET    | `/admin/settings/maintenance`                     | Settings permission                                                    |
| PUT    | `/admin/settings/maintenance`                     | Settings permission                                                    |
| GET    | `/admin/settings/marketplace`                     | Settings permission; service prices, grace period, and policy settings |
| PUT    | `/admin/settings/marketplace`                     | Settings permission                                                    |
| GET    | `/admin/dashboard-preferences`                    | Admin                                                                  |
| PUT    | `/admin/dashboard-preferences`                    | Admin; own preferences                                                 |
| GET    | `/admin/analytics/overview`                       | Analytics permission                                                   |
| GET    | `/admin/analytics/suppliers`                      | Analytics permission                                                   |
| GET    | `/admin/analytics/orders`                         | Analytics permission                                                   |
| POST   | `/admin/analytics/exports`                        | Analytics permission                                                   |
| GET    | `/admin/analytics/exports/:exportId`              | Export owner or analytics permission                                   |
| GET    | `/admin/analytics/exports/:exportId/download`     | Export owner or analytics permission; short-lived download             |
| GET    | `/admin/audit-logs`                               | Audit-log permission                                                   |
| GET    | `/admin/activity-events`                          | Activity-feed permission                                               |
| GET    | `/supplier/analytics/overview`                    | Own supplier; plan-entitled                                            |
| GET    | `/supplier/dashboard-preferences`                 | Own supplier                                                           |
| PUT    | `/supplier/dashboard-preferences`                 | Own supplier                                                           |

## Implementation and compatibility

The existing catalog query routes keep their current pagination/filter
contract. Mutating routes must validate DTOs, enforce ownership and
permissions server-side, and use transactions for order creation and
status history. Private identity documents must never be returned through
public media URLs. The generated OpenAPI document must be kept synchronized
with the implemented subset and must not advertise unimplemented routes as
available.

List routes use the shared `page`/`pageSize` pagination convention unless
the route is a bounded summary. Collection creation uses `POST`, partial
updates use `PATCH`, full replacement of preference/configuration sets uses
`PUT`, and removal uses `DELETE` only where history and ownership rules
permit it. Action routes use explicit sub-resources (`.../decision`,
`.../confirm-delivery`, `.../read`) and must be idempotent where retrying a
request could otherwise duplicate a business action.

## Required cross-cutting behavior

- Protected routes verify Firebase ID tokens; authorization then checks
  capability, RBAC permission, and resource ownership independently.
- Responses use the standard success/error envelope. DTO validation rejects
  unknown fields. Monetary values use decimal-safe inputs/outputs.
- Public catalog routes exclude unpublished products, inactive categories,
  unapproved brands/suppliers, private contacts, and private media. Supplier
  phone/WhatsApp details are returned only when explicitly published by that
  supplier.
- Checkout revalidates prices and quantities and reports changed prices
  before order creation. It does not reserve stock or auto-decrement
  supplier-maintained quantities.
- Every order transition writes actor, timestamp, old/new status, and note
  to history. Supplier transitions are sequential; customer delivery
  confirmation is explicit (including guest customers); Admin review never
  silently rewrites history.
- Receipts are platform-generated order summaries, not tax invoices or
  supplier sales receipts. Guest order lookup requires order number and
  phone verification and returns a limited, rate-limited order credential
  for subsequent tracking/actions. Phone numbers are never accepted in URL
  query strings.
- Cancellation is available to registered customers and verified guest
  customers under the same policy. Shipped/delivered cancellations are
  recorded and flagged for Admin follow-up; they do not erase order history.
- Suspending a supplier automatically cancels only pending orders.
  Confirmed, processing, and shipped orders remain active for individual
  review.
- Notifications are in-app, critical notices cannot be disabled, and
  expired notifications are retained for no more than 30 days.
- Manual service payments activate features only after Finance approval.
  Verification identity approval and payment approval are separate.
- Background tasks (promotion expiry, subscription grace/downgrade,
  notification cleanup, and search synchronization) are asynchronous
  operational jobs, not synchronous REST routes. Analytics CSV exports are
  generated synchronously and expire after a short-lived download window.
- Payment-provider webhooks, online customer payments, delivery-service
  endpoints, inventory management, stock reservations, automatic quantity
  deduction, and supplier order exports are explicitly out of scope.
