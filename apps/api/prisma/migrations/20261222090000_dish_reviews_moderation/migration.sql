-- Delivery-gated dish reviews + moderation queue (FR-9.17-FR-9.19)
ALTER TYPE "ReportTarget" ADD VALUE 'DISH_REVIEW';

CREATE TYPE "DishReviewStatus" AS ENUM ('VISIBLE', 'HIDDEN');

ALTER TABLE "dishes"
ADD COLUMN "flagged_for_review" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "flag_reason" VARCHAR(300),
ADD COLUMN "flagged_at" TIMESTAMP(3);

CREATE TABLE "dish_reviews" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "dish_id" TEXT NOT NULL,
    "kitchen_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "comment" VARCHAR(500),
    "status" "DishReviewStatus" NOT NULL DEFAULT 'VISIBLE',
    "moderation_note" VARCHAR(300),
    "moderated_by_id" TEXT,
    "moderated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dish_reviews_stars_check" CHECK ("stars" BETWEEN 1 AND 5),
    CONSTRAINT "dish_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "dish_reviews_order_id_dish_id_key" ON "dish_reviews"("order_id", "dish_id");
CREATE INDEX "dish_reviews_dish_id_status_created_at_idx" ON "dish_reviews"("dish_id", "status", "created_at");
CREATE INDEX "dish_reviews_kitchen_id_status_idx" ON "dish_reviews"("kitchen_id", "status");
CREATE INDEX "dish_reviews_status_created_at_idx" ON "dish_reviews"("status", "created_at");
CREATE INDEX "dish_reviews_user_id_idx" ON "dish_reviews"("user_id");

ALTER TABLE "dish_reviews" ADD CONSTRAINT "dish_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dish_reviews" ADD CONSTRAINT "dish_reviews_dish_id_fkey" FOREIGN KEY ("dish_id") REFERENCES "dishes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dish_reviews" ADD CONSTRAINT "dish_reviews_kitchen_id_fkey" FOREIGN KEY ("kitchen_id") REFERENCES "kitchens"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dish_reviews" ADD CONSTRAINT "dish_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dish_reviews" ADD CONSTRAINT "dish_reviews_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
