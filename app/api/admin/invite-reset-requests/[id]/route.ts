// app/api/admin/invite-reset-requests/[id]/route.ts
// Admin: approve or deny a reset request

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { sendInviteEmail, EmailApiKeyMissingError, EmailSendRejectedError } from "@/lib/email";
import { logActivity } from "@/lib/activity/log";
import { randomUUID } from "crypto";
import { z } from "zod";

const isAdmin = (role: string) => role === "founder" || role === "admin";

const decisionSchema = z.object({
  action: z.enum(["approve", "deny"]),
});

// PATCH — approve or deny a reset request
export async function PATCH(req: NextRequest, routeCtx: { params: { id: string } }) {
  return withApiTrace(req, "/api/admin/invite-reset-requests/[id]", async (req: NextRequest, routeCtx) => {
    const { params } = routeCtx;

    try {
      const user = await requireAuth();
      if (!isAdmin(user.role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const body = await req.json();
      const parsed = decisionSchema.safeParse(body);

      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid request: action must be 'approve' or 'deny'" }, { status: 400 });
      }

      const { action } = parsed.data;

      const resetRequest = await prisma.inviteResetRequest.findUnique({
        where: { id: params.id },
        include: {
          invite: {
            include: {
              sender: true,
            },
          },
          requester: true,
        },
      });

      if (!resetRequest) {
        return NextResponse.json({ error: "Reset request not found" }, { status: 404 });
      }

      if (resetRequest.status !== "PENDING") {
        return NextResponse.json({ error: "This request has already been processed" }, { status: 400 });
      }

      const now = new Date();

      if (action === "deny") {
        await prisma.inviteResetRequest.update({
          where: { id: params.id },
          data: {
            status: "DENIED",
            adminId: user.id,
            decidedAt: now,
          },
        });

        await logActivity({
          actorId: user.id,
          actorName: `${user.firstName} ${user.lastName}`,
          action: "invite.reset_denied",
          detail: `Denied reset request for invite to ${resetRequest.invite.recipientEmail}`,
        });

        return NextResponse.json({ success: true, action: "denied" });
      }

      // Approve: reset the invite
      const newToken = randomUUID();
      const newExpiresAt = new Date();
      newExpiresAt.setDate(newExpiresAt.getDate() + 7);

      // Update the reset request
      await prisma.inviteResetRequest.update({
        where: { id: params.id },
        data: {
          status: "APPROVED",
          adminId: user.id,
          decidedAt: now,
        },
      });

      // Reset the invite
      const updatedInvite = await prisma.invite.update({
        where: { id: resetRequest.inviteId },
        data: {
          status: "PENDING",
          attempts: 0,
          token: newToken,
          expiresAt: newExpiresAt,
        },
      });

      // Log the approval
      await logActivity({
        actorId: user.id,
        actorName: `${user.firstName} ${user.lastName}`,
        action: "invite.reset_approved",
        detail: `Approved reset for invite to ${resetRequest.invite.recipientEmail} (requested by ${resetRequest.requester.firstName} ${resetRequest.requester.lastName})`,
      });

      // Try to send the invite email
      let emailStatus: "sent" | "failed" | "key_missing" = "sent";
      let emailError: string | null = null;
      const inviteUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/invite/${newToken}`;

      try {
        await sendInviteEmail(updatedInvite, resetRequest.invite.sender);
      } catch (mailErr) {
        console.error("[invite-reset/send-email]", mailErr);
        if (mailErr instanceof EmailApiKeyMissingError) {
          emailStatus = "key_missing";
          emailError = "RESEND_API_KEY not configured";
        } else if (mailErr instanceof EmailSendRejectedError) {
          emailStatus = "failed";
          emailError = mailErr.message;
        } else {
          emailStatus = "failed";
          emailError = "Unknown email error";
        }
      }

      return NextResponse.json({
        success: true,
        action: "approved",
        invite: {
          id: updatedInvite.id,
          token: newToken,
          expiresAt: newExpiresAt.toISOString(),
          recipientEmail: updatedInvite.recipientEmail,
        },
        email: {
          status: emailStatus,
          error: emailError,
          inviteUrl: emailStatus !== "sent" ? inviteUrl : undefined,
        },
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      if (e.message === "UNAUTHORIZED") {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
      }
      console.error("[admin/invite-reset-requests PATCH]", err);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  }, routeCtx);
}
