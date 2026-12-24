CREATE TYPE "PaymentMethod" AS ENUM ('COD', 'ONLINE');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

ALTER TABLE "orders"
  ADD COLUMN "payment_method" "PaymentMethod" NOT NULL DEFAULT 'COD',
  ADD COLUMN "payment_status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "razorpay_order_id" TEXT,
  ADD COLUMN "razorpay_payment_id" TEXT,
  ADD COLUMN "paid_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "orders_razorpay_order_id_key" ON "orders"("razorpay_order_id");
CREATE INDEX "orders_payment_method_payment_status_idx" ON "orders"("payment_method", "payment_status");
