-- Additive presence fallback. Safe if preview db push already added the column.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3);
