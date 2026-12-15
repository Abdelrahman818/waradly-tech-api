CREATE TYPE "ContentStatus" AS ENUM ('VISIBLE', 'HIDDEN', 'REMOVED');

CREATE TABLE "product_reviews" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "title" TEXT,
    "body" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'VISIBLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "product_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5)
);

CREATE TABLE "product_questions" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'VISIBLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "question_replies" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'VISIBLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_replies_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "wishlist_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wishlist_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_reviews_product_id_user_id_key"
    ON "product_reviews"("product_id", "user_id");
CREATE INDEX "product_reviews_product_id_status_created_at_idx"
    ON "product_reviews"("product_id", "status", "created_at");
CREATE INDEX "product_reviews_user_id_created_at_idx"
    ON "product_reviews"("user_id", "created_at");
CREATE INDEX "product_questions_product_id_status_created_at_idx"
    ON "product_questions"("product_id", "status", "created_at");
CREATE INDEX "product_questions_user_id_created_at_idx"
    ON "product_questions"("user_id", "created_at");
CREATE UNIQUE INDEX "question_replies_question_id_author_user_id_key"
    ON "question_replies"("question_id", "author_user_id");
CREATE INDEX "question_replies_question_id_status_created_at_idx"
    ON "question_replies"("question_id", "status", "created_at");
CREATE UNIQUE INDEX "wishlist_items_user_id_product_id_key"
    ON "wishlist_items"("user_id", "product_id");
CREATE INDEX "wishlist_items_user_id_created_at_idx"
    ON "wishlist_items"("user_id", "created_at");

ALTER TABLE "product_reviews"
    ADD CONSTRAINT "product_reviews_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_reviews"
    ADD CONSTRAINT "product_reviews_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_questions"
    ADD CONSTRAINT "product_questions_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_questions"
    ADD CONSTRAINT "product_questions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "question_replies"
    ADD CONSTRAINT "question_replies_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "product_questions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "question_replies"
    ADD CONSTRAINT "question_replies_author_user_id_fkey"
    FOREIGN KEY ("author_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "wishlist_items"
    ADD CONSTRAINT "wishlist_items_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "wishlist_items"
    ADD CONSTRAINT "wishlist_items_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
