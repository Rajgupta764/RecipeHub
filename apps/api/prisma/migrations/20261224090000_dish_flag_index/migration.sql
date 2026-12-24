-- Index used by admin flagged-dish queries and review auto-flagging.
CREATE INDEX "dishes_flagged_for_review_idx" ON "dishes"("flagged_for_review");
