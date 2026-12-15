CREATE TYPE "SupportTicketStatus" AS ENUM (
    'OPEN',
    'IN_PROGRESS',
    'WAITING_FOR_USER',
    'RESOLVED',
    'CLOSED'
);

CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_ticket_messages" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_ticket_attachments" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_attachments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "support_ticket_attachments_asset_id_key"
    ON "support_ticket_attachments"("asset_id");
CREATE INDEX "support_tickets_owner_user_id_created_at_idx"
    ON "support_tickets"("owner_user_id", "created_at");
CREATE INDEX "support_tickets_status_created_at_idx"
    ON "support_tickets"("status", "created_at");
CREATE INDEX "support_ticket_messages_ticket_id_created_at_idx"
    ON "support_ticket_messages"("ticket_id", "created_at");
CREATE INDEX "support_ticket_attachments_ticket_id_created_at_idx"
    ON "support_ticket_attachments"("ticket_id", "created_at");

ALTER TABLE "support_tickets"
    ADD CONSTRAINT "support_tickets_owner_user_id_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_ticket_id_fkey"
    FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_author_user_id_fkey"
    FOREIGN KEY ("author_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_ticket_attachments"
    ADD CONSTRAINT "support_ticket_attachments_ticket_id_fkey"
    FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_ticket_attachments"
    ADD CONSTRAINT "support_ticket_attachments_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "media_assets"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_ticket_attachments"
    ADD CONSTRAINT "support_ticket_attachments_uploaded_by_user_id_fkey"
    FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
