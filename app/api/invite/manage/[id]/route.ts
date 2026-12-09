// app/api/invite/manage/[id]/route.ts

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { logActivity } from "@/lib/activity/log";
import { declineUnderfilledTrustRequestsAfterInviteRemoved } from "@/lib/trust/tuProposal";
import { hasInviteBeenRegistered, normalizeInviteEmail } from "@/lib/invite";

const isAdmin = (role: string) => role === "founder" || role === "admin";

// PATCH — cancel a pending or in-process invite: sets status to CANCELLED
export async function PATCH(_req: NextRequest, routeCtx: { params: { id: string } }) {
  return withApiTrace(_req, "/api/invite/manage/[id]", async (_req: NextRequest, routeCtx) => {
const { params } = routeCtx;

  try {
    const user = await requireAuth();
    const invite = await prisma.invite.findUnique({ where: { id: params.id } });

    if (!invite) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (invite.senderId !== user.id && !isAdmin(user.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Allow cancelling PENDING or ACCEPTED (in-process) invites
    if (invite.status !== "PENDING" && invite.status !== "ACCEPTED") {
      return NextResponse.json({ error: "Only pending or in-process invites can be cancelled" }, { status: 400 });
    }

    // For ACCEPTED invites, check if user has already registered
    if (invite.status === "ACCEPTED") {
      const registered = await hasInviteBeenRegistered(invite);
      if (registered) {
        return NextResponse.json({ error: "Cannot cancel — the invitee has already registered" }, { status: 400 });
      }
    }

    const inviteId = params.id;
    const tuRequestIds = (
      await prisma.trustUnitRequestPendingInvite.findMany({
        where: { inviteId },
        select: { requestId: true },
      })
    ).map((s) => s.requestId);
    
    // Set status to CANCELLED instead of deleting (keeps the row visible)
    await prisma.invite.update({
      where: { id: inviteId },
      data: { status: "CANCELLED" },
    });
    await declineUnderfilledTrustRequestsAfterInviteRemoved(tuRequestIds);

    await logActivity({
      actorId:   user.id,
      actorName: `${user.firstName} ${user.lastName}`,
      action:    "invite.cancel",
      detail:    `Cancelled invite to ${invite.recipientEmail}`,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.message === "UNAUTHORIZED") return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    console.error("[invite/manage PATCH]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
  }, routeCtx);
}

// DELETE — permanently remove any invite (admin or sender)
// Refuses to delete REGISTERED or ACCEPTED-with-registered-user invites
export async function DELETE(_req: NextRequest, routeCtx: { params: { id: string } }) {
  return withApiTrace(_req, "/api/invite/manage/[id]", async (_req: NextRequest, routeCtx) => {
const { params } = routeCtx;

  try {
    const user = await requireAuth();
    const invite = await prisma.invite.findUnique({ where: { id: params.id } });

    if (!invite) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (invite.senderId !== user.id && !isAdmin(user.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Refuse to delete REGISTERED invites
    if (invite.status === "REGISTERED") {
      return NextResponse.json({ error: "Cannot delete — the invitee has registered" }, { status: 400 });
    }

    // For ACCEPTED invites, check if user has already registered
    if (invite.status === "ACCEPTED") {
      const registered = await hasInviteBeenRegistered(invite);
      if (registered) {
        return NextResponse.json({ error: "Cannot delete — the invitee has already registered" }, { status: 400 });
      }
    }

    const inviteId = params.id;
    const tuRequestIds = (
      await prisma.trustUnitRequestPendingInvite.findMany({
        where: { inviteId },
        select: { requestId: true },
      })
    ).map((s) => s.requestId);
    await prisma.invite.delete({ where: { id: inviteId } });
    await declineUnderfilledTrustRequestsAfterInviteRemoved(tuRequestIds);

    await logActivity({
      actorId:   user.id,
      actorName: `${user.firstName} ${user.lastName}`,
      action:    "invite.delete",
      detail:    `Deleted invite to ${invite.recipientEmail} (was ${invite.status})`,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.message === "UNAUTHORIZED") return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    console.error("[invite/manage DELETE]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
  }, routeCtx);
}
