-- Customer app (phase 3): additive only.
-- Address label ("البيت", "الشغل") and an index for the newest offers.

-- AlterTable
ALTER TABLE "Address" ADD COLUMN     "label" TEXT;

-- CreateIndex
CREATE INDEX "Offer_startsAt_reviewStatus_hidden_idx" ON "Offer"("startsAt", "reviewStatus", "hidden");
