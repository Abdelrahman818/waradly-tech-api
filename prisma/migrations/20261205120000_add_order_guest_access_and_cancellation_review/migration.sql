ALTER TABLE "checkouts"
    ADD COLUMN "guest_access_token_hash" TEXT,
    ADD COLUMN "guest_access_expires_at" TIMESTAMP(3);

ALTER TABLE "orders"
    ADD COLUMN "cancellation_reason" TEXT,
    ADD COLUMN "cancellation_review_required" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "checkouts_guest_access_expires_at_idx"
    ON "checkouts"("guest_access_expires_at");
