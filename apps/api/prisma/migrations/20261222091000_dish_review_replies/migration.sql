-- Kitchen owner replies to visible dish reviews
ALTER TABLE "dish_reviews"
ADD COLUMN "owner_reply" VARCHAR(500),
ADD COLUMN "owner_replied_at" TIMESTAMP(3);
