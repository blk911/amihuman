-- Additive universe, reach invites, and watch log. No drops or renames.

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "universeVisibility" TEXT NOT NULL DEFAULT 'standard';

DO $$ BEGIN
  CREATE TYPE "ReachInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "reach_invites" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "bridgeId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "status" "ReachInviteStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "reach_invites_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "reach_invites_senderId_createdAt_idx" ON "reach_invites"("senderId", "createdAt");
CREATE INDEX IF NOT EXISTS "reach_invites_recipientId_status_idx" ON "reach_invites"("recipientId", "status");

CREATE TABLE IF NOT EXISTS "universe_events" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "targetId" TEXT,
    "kind" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "universe_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "universe_events_actorId_createdAt_idx" ON "universe_events"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "universe_events_kind_createdAt_idx" ON "universe_events"("kind", "createdAt");

CREATE TABLE IF NOT EXISTS "universe_flags" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "universe_flags_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "universe_flags_userId_active_idx" ON "universe_flags"("userId", "active");

CREATE TABLE IF NOT EXISTS "universe_notices" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "aboutUserId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    CONSTRAINT "universe_notices_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "universe_notices_userId_readAt_idx" ON "universe_notices"("userId", "readAt");

DO $$ BEGIN
  ALTER TABLE "reach_invites" ADD CONSTRAINT "reach_invites_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "reach_invites" ADD CONSTRAINT "reach_invites_bridgeId_fkey" FOREIGN KEY ("bridgeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "reach_invites" ADD CONSTRAINT "reach_invites_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "universe_events" ADD CONSTRAINT "universe_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "universe_flags" ADD CONSTRAINT "universe_flags_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "universe_notices" ADD CONSTRAINT "universe_notices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
