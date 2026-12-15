CREATE TYPE "DisputeStatus" AS ENUM (
    'OPEN',
    'IN_REVIEW',
    'RESOLVED',
    'REJECTED'
);
CREATE TYPE "ReportTargetType" AS ENUM (
    'PRODUCT',
    'SUPPLIER',
    'REVIEW',
    'QUESTION'
);
CREATE TYPE "ReportStatus" AS ENUM (
    'OPEN',
    'IN_REVIEW',
    'ACTIONED',
    'REJECTED'
);

CREATE TABLE "order_disputes" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "opened_by_user_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_disputes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "dispute_messages" (
    "id" UUID NOT NULL,
    "dispute_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispute_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "dispute_evidence" (
    "id" UUID NOT NULL,
    "dispute_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispute_evidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "content_reports" (
    "id" UUID NOT NULL,
    "reporter_user_id" UUID NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_note" TEXT,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "content_report_evidence" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_report_evidence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "order_disputes_order_id_key" ON "order_disputes"("order_id");
CREATE INDEX "order_disputes_status_created_at_idx"
    ON "order_disputes"("status", "created_at");
CREATE INDEX "order_disputes_opened_by_user_id_created_at_idx"
    ON "order_disputes"("opened_by_user_id", "created_at");
CREATE INDEX "dispute_messages_dispute_id_created_at_idx"
    ON "dispute_messages"("dispute_id", "created_at");
CREATE UNIQUE INDEX "dispute_evidence_asset_id_key"
    ON "dispute_evidence"("asset_id");
CREATE INDEX "dispute_evidence_dispute_id_created_at_idx"
    ON "dispute_evidence"("dispute_id", "created_at");
CREATE UNIQUE INDEX "content_reports_reporter_user_id_target_type_target_id_key"
    ON "content_reports"("reporter_user_id", "target_type", "target_id");
CREATE INDEX "content_reports_status_created_at_idx"
    ON "content_reports"("status", "created_at");
CREATE INDEX "content_reports_target_type_target_id_idx"
    ON "content_reports"("target_type", "target_id");
CREATE UNIQUE INDEX "content_report_evidence_asset_id_key"
    ON "content_report_evidence"("asset_id");
CREATE INDEX "content_report_evidence_report_id_created_at_idx"
    ON "content_report_evidence"("report_id", "created_at");

ALTER TABLE "order_disputes"
    ADD CONSTRAINT "order_disputes_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_disputes"
    ADD CONSTRAINT "order_disputes_opened_by_user_id_fkey"
    FOREIGN KEY ("opened_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_disputes"
    ADD CONSTRAINT "order_disputes_decided_by_user_id_fkey"
    FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dispute_messages"
    ADD CONSTRAINT "dispute_messages_dispute_id_fkey"
    FOREIGN KEY ("dispute_id") REFERENCES "order_disputes"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dispute_messages"
    ADD CONSTRAINT "dispute_messages_author_user_id_fkey"
    FOREIGN KEY ("author_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dispute_evidence"
    ADD CONSTRAINT "dispute_evidence_dispute_id_fkey"
    FOREIGN KEY ("dispute_id") REFERENCES "order_disputes"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dispute_evidence"
    ADD CONSTRAINT "dispute_evidence_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "media_assets"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dispute_evidence"
    ADD CONSTRAINT "dispute_evidence_uploaded_by_user_id_fkey"
    FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "content_reports"
    ADD CONSTRAINT "content_reports_reporter_user_id_fkey"
    FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "content_reports"
    ADD CONSTRAINT "content_reports_reviewed_by_user_id_fkey"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "content_report_evidence"
    ADD CONSTRAINT "content_report_evidence_report_id_fkey"
    FOREIGN KEY ("report_id") REFERENCES "content_reports"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "content_report_evidence"
    ADD CONSTRAINT "content_report_evidence_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "media_assets"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "content_report_evidence"
    ADD CONSTRAINT "content_report_evidence_uploaded_by_user_id_fkey"
    FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
