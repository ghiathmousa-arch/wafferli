-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "pendingAt" TIMESTAMP(3),
ADD COLUMN     "pendingChanges" JSONB;

