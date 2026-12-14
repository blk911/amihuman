-- Additive friend-request table. Does not alter trust units or existing rows.

DO $$ BEGIN
  CREATE TYPE "ProfileConnectStatus" AS ENUM ('PENDING', 'ACCEPTED', 'IGNORED', 'BLOCKED', 'REMOVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "profile_connect_requests" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "note" TEXT,
    "status" "ProfileConnectStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    CONSTRAINT "profile_connect_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "profile_connect_requests_requesterId_createdAt_idx" ON "profile_connect_requests"("requesterId", "createdAt");
CREATE INDEX IF NOT EXISTS "profile_connect_requests_targetId_status_idx" ON "profile_connect_requests"("targetId", "status");
CREATE INDEX IF NOT EXISTS "profile_connect_requests_requesterId_targetId_idx" ON "profile_connect_requests"("requesterId", "targetId");

DO $$ BEGIN
  ALTER TABLE "profile_connect_requests" ADD CONSTRAINT "profile_connect_requests_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "profile_connect_requests" ADD CONSTRAINT "profile_connect_requests_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
