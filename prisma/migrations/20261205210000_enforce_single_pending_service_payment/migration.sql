CREATE UNIQUE INDEX "service_payment_requests_pending_subscription_key"
    ON "service_payment_requests"("subscription_request_id")
    WHERE "status" = 'PENDING' AND "subscription_request_id" IS NOT NULL;

CREATE UNIQUE INDEX "service_payment_requests_pending_promotion_key"
    ON "service_payment_requests"("promotion_id")
    WHERE "status" = 'PENDING' AND "promotion_id" IS NOT NULL;
