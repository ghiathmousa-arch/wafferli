-- AlterTable
ALTER TABLE "Category" ADD COLUMN "icon" TEXT NOT NULL DEFAULT 'tag';

-- AlterTable
ALTER TABLE "Area" ADD COLUMN "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Invite" ADD COLUMN "phone" TEXT,
ADD COLUMN "storeName" TEXT;
