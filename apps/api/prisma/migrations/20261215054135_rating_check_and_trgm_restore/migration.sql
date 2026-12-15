-- CreateIndex
CREATE INDEX "ingredients_name_trgm_idx" ON "ingredients" USING GIN ("name" gin_trgm_ops);

-- CheckConstraint (SCHEMA 4.12 — stars range 1..5; Prisma cannot express CHECK)
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_stars_check" CHECK ("stars" >= 1 AND "stars" <= 5);
