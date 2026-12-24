CREATE TYPE "KitchenStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "users"
ADD COLUMN "is_banned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "ban_reason" VARCHAR(300),
ADD COLUMN "banned_at" TIMESTAMP(3);

ALTER TABLE "kitchens"
ADD COLUMN "status" "KitchenStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN "review_note" VARCHAR(300),
ADD COLUMN "reviewed_at" TIMESTAMP(3);

CREATE INDEX "kitchens_status_idx" ON "kitchens"("status");
