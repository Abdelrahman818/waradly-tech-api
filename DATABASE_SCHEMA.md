# WaradlyTech Database Schema

## 1. Purpose and status

This document describes the intended PostgreSQL data model at domain
level. It is a design baseline, not a substitute for the actual Prisma
schema and migrations. Final column types, indexes, nullability, and
relation names must be confirmed during implementation.

The initial Prisma schema lives at `prisma/schema.prisma`; the initial
catalog migration is in `prisma/migrations/20261204110000_initial_catalog`.
The Prisma schema and applied migrations are authoritative as the data
model is expanded.

The current implementation contains the user, customer profile, supplier,
catalog, cart, checkout, and supplier-order tables. Checkout/order API
operations are not implemented yet. RBAC, supplier plans, communications,
moderation, media ownership, and platform-operation tables remain planned;
this is not yet the complete marketplace schema.

## 2. Core identity

### `users`

-   `id` UUID primary key.
-   `firebase_uid` unique.
-   nullable contact `email`, verified `phone`, and `full_name`.
-   `preferred_language` (`en` or `ar`).
-   `account_status`.
-   `created_at`, `updated_at`, `deleted_at`.

Firebase is the authentication provider. Do not store passwords. Firebase
phone-auth accounts may use a reserved internal email alias for their linked
password credential; never expose or treat that alias as a contact email.
Use the verified phone claim as the account's phone identity.

### `customer_profiles`

-   `id`, `user_id` unique FK.
-   `governorate`, `city`, `street_address`, `delivery_notes`.
-   timestamps.

### `suppliers`

-   `id`, `owner_user_id` FK.
-   `business_name`, unique `username`, description.
-   contact details and location fields.
-   `status` (pending/approved/rejected/suspended).
-   verification state and profile metadata.
-   timestamps.

A user can have both customer and supplier capabilities. Supplier
business information is separate from user identity.

### Admin identity and authorization

-   `admin_roles`
-   `permissions`
-   `admin_role_permissions`
-   `user_admin_roles`

Only the Super Admin can create Admin accounts and assign roles. The
system has one active Super Admin under the agreed operating model.

## 3. Catalog

### `categories`

-   parent-child relationship.
-   bilingual names, slug, image, status, sort order.

### `category_spec_fields`

-   category FK.
-   field key, bilingual label, type, required flag, validation config,
    display order.
-   Must support evolving category-specific specifications.

### `brands`

-   name, slug, logo, approval state.

### `brand_suggestions`

-   supplier FK, proposed name, review status, Admin decision.

### `products`

-   supplier, category, brand FKs.
-   bilingual name/description, slug, model number.
-   price, currency, manually maintained quantity.
-   condition, warranty fields, JSONB specifications.
-   visibility/moderation status and timestamps.

### `product_images`

-   product FK, secure URL, Cloudinary public ID, sort order, primary
    flag.

No product variants. Distinct model/specification versions are separate
products. Each product has 1--5 images. No inventory-management tables
or stock movement subsystem.

## 4. Cart and checkout

### `carts`

-   optional user FK or guest cart token hash.
-   status and timestamps.

### `cart_items`

-   cart and product FKs.
-   quantity and price observation fields as needed.

### `checkouts`

-   customer/guest identity reference.
-   checkout number, contact/delivery snapshot.
-   subtotal, total, currency, COD method, status, idempotency key.

### `orders`

-   checkout FK, supplier FK, customer reference.
-   order number, status, totals, currency.
-   delivery/contact snapshot.
-   supplier order read state (`read_at` or equivalent).

### `order_items`

-   order FK.
-   product reference where retained.
-   immutable product name/model/condition/specification/price/quantity
    snapshots.
-   line total.

### `order_status_history`

-   order FK, old/new status, actor, timestamp, note.

### `order_receipts`

-   order/checkout references, generated PDF asset metadata, generation
    status.

Platform-generated receipts are platform order summaries, not tax
invoices or supplier-issued sales receipts.

## 5. Payments and monetization

### `supplier_plans`

-   dynamic plan definitions, active state, billing options, product
    limit, feature entitlements, prices.

### `supplier_subscriptions`

-   supplier, plan snapshot/reference, billing cycle, start/end, grace
    end, status.

### `service_payment_requests`

-   supplier, service type, amount, currency, payment method/reference,
    proof asset, review status, Admin reviewer.

Used for plan upgrades, verification, and featured promotions. Customer
product orders remain COD.

### `supplier_verifications`

-   supplier, identity-document private asset reference, identity review
    status, payment status, validity period, Admin decisions.

### `promotions`

-   supplier/product, type, amount, duration, status, start/end, payment
    reference.

## 6. Customer engagement

-   `reviews`: customer, product, order item, rating, text, moderation
    status.
-   `questions`: product, customer, content, visibility, timestamps.
-   `question_replies`: question, author, content, visibility,
    timestamps.
-   `wishlists` and `wishlist_items`.
-   Comparison may be computed from product data and need not be
    persisted.

## 7. Communications and moderation

-   `notifications`: recipient, type, localized content or message key,
    reference, read state, expiry.
-   `notification_preferences`: user and preference settings.
-   `support_tickets`, `support_messages`, `support_attachments`.
-   `disputes`, `dispute_messages`, `dispute_evidence`.
-   `reports`: reporter, target type/ID, reason, description, evidence,
    status, Admin notes.
-   `announcements`, `announcement_acknowledgements`.
-   `homepage_banners`.

## 8. Platform operations

-   `audit_logs`: critical Admin action, actor, target, timestamp.
-   `activity_events`: broader activity feed events.
-   `maintenance_settings`.
-   `dashboard_preferences`.
-   `analytics_exports`.
-   `media_assets` or equivalent ownership registry.
-   background job state may be stored using BullMQ/Redis rather than
    application tables where appropriate.

## 9. Data integrity requirements

-   Foreign keys and unique constraints for usernames, Firebase UID,
    order numbers, and relevant idempotency keys.
-   Use transactions for checkout and order splitting.
-   Preserve order snapshots when product data changes or is deleted.
-   Prevent deleting products/categories/brands when active orders
    violate the defined rules.
-   Anonymize customer personal information on eligible account deletion
    while preserving required order history.
-   Restrict identity-document access to explicitly authorized Admins.
-   Define retention and deletion policy for private identity documents
    before launch.

## 10. Required indexes to evaluate

-   Product listing/search filter columns.
-   Supplier username and status.
-   Category parent and slug.
-   Order number, checkout number, customer/supplier/status/date.
-   Notification recipient/read/expiry.
-   Ticket/dispute status and assignee.
-   Unique idempotency key scope.
-   Foreign keys used in frequent joins.

The final Prisma schema and migration history are authoritative.
