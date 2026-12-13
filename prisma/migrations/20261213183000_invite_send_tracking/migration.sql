-- Additive invite send tracking. Safe if preview db push already added the columns.
ALTER TABLE "invites" ADD COLUMN IF NOT EXISTS "sendCount" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "invites" ADD COLUMN IF NOT EXISTS "lastSentAt" TIMESTAMP(3);
