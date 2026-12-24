-- Marketplace end-to-end upgrade: structured delivery addresses, saved
-- addresses, order status history and dish menu categories.

-- AlterTable: dish category
ALTER TABLE "dishes" ADD COLUMN "category" VARCHAR(40) NOT NULL DEFAULT 'Main Course';

-- AlterTable: structured delivery address snapshot on orders (nullable so
-- pre-existing orders keep working; every new order populates them)
ALTER TABLE "orders"
  ADD COLUMN "recipient_name" VARCHAR(80),
  ADD COLUMN "phone" VARCHAR(15),
  ADD COLUMN "pincode" VARCHAR(10),
  ADD COLUMN "line1" VARCHAR(150),
  ADD COLUMN "line2" VARCHAR(200),
  ADD COLUMN "landmark" VARCHAR(100),
  ADD COLUMN "city" VARCHAR(80),
  ADD COLUMN "state" VARCHAR(80);

-- CreateTable: saved addresses (address book)
CREATE TABLE "addresses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "label" VARCHAR(30) NOT NULL DEFAULT 'Home',
    "full_name" VARCHAR(80) NOT NULL,
    "phone" VARCHAR(15) NOT NULL,
    "pincode" VARCHAR(10) NOT NULL,
    "line1" VARCHAR(150) NOT NULL,
    "line2" VARCHAR(200) NOT NULL,
    "landmark" VARCHAR(100),
    "city" VARCHAR(80) NOT NULL,
    "state" VARCHAR(80) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable: order status timeline
CREATE TABLE "order_status_events" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "addresses_user_id_idx" ON "addresses"("user_id");

-- CreateIndex
CREATE INDEX "order_status_events_order_id_created_at_idx" ON "order_status_events"("order_id", "created_at");

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_events" ADD CONSTRAINT "order_status_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill status history for existing orders so tracking has a timeline.
INSERT INTO "order_status_events" ("id", "order_id", "status", "created_at")
SELECT 'hist_' || o."id" || '_placed', o."id", 'PLACED', o."placed_at"
FROM "orders" o
WHERE NOT EXISTS (SELECT 1 FROM "order_status_events" e WHERE e."order_id" = o."id");

INSERT INTO "order_status_events" ("id", "order_id", "status", "created_at")
SELECT 'hist_' || o."id" || '_current', o."id", o."status", o."updated_at"
FROM "orders" o
WHERE o."status" <> 'PLACED'
  AND NOT EXISTS (
    SELECT 1 FROM "order_status_events" e
    WHERE e."order_id" = o."id" AND e."status" = o."status"
  );
