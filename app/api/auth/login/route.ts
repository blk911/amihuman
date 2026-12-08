// app/api/auth/login/route.ts

import { withApiTraceLite } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { verifyPassword, setSessionCookie } from "@/lib/auth";
import { refreshPolicySnapshotIfTierChanged } from "@/lib/aihsafe/policy";
import { z } from "zod";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(0),
});

/** Only columns login needs — avoids 500 if production DB lags schema (new columns not migrated yet). */
const LOGIN_USER_SELECT = {
  id: true,
  email: true,
  passwordHash: true,
  firstName: true,
  lastName: true,
  role: true,
  photoUrl: true,
  status: true,
  lastLoginAt: true,
  loginCount: true,
} as const;

export async function POST(req: NextRequest) {
  return withApiTraceLite(req, "/api/auth/login", async (req: NextRequest) => {

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 400 });
    }

    const { email, password } = parsed.data;
    const emailInput = email.trim();

    // Case-insensitive match — stored email may differ only by casing (Postgres unique is case-sensitive).
    const user = await prisma.user.findFirst({
      where: { email: { equals: emailInput, mode: "insensitive" } },
      select: LOGIN_USER_SELECT,
    });
    if (!user) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const devBypass = process.env.DEV_BYPASS === "true";
    if (!devBypass) {
      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
      }
    }

    if (user.status === "suspended") {
      return NextResponse.json(
        { error: "Your account is suspended. Please contact support." },
        { status: 403 },
      );
    }
    if (user.status === "archived" || user.status === "blocked") {
      return NextResponse.json({ error: "This account is no longer active." }, { status: 403 });
    }

    // Capture previous login time before overwriting it
    const prevLoginAt = user.lastLoginAt;
    const currentLoginCount = user.loginCount ?? 0;

    // Limit RETURNING columns — an unscoped update asks Postgres for every User column and fails if DB lags schema.
    await Promise.all([
      setSessionCookie(user.id, req),
      prisma.user.update({
        where: { id: user.id },
        data: { 
          lastLoginAt: new Date(),
          loginCount: currentLoginCount + 1,
        },
        select: { id: true },
      }),
    ]);

    // Refresh Family Safe policy snapshot if age tier has changed since last login.
    // Fire-and-forget: never blocks the login response.
    refreshPolicySnapshotIfTierChanged(user.id).catch(console.error);

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        photoUrl: user.photoUrl,
        prevLoginAt: prevLoginAt?.toISOString() ?? null,
        // Return loginCount AFTER increment (currentLoginCount + 1)
        loginCount: currentLoginCount + 1,
      },
    });
  } catch (err) {
    console.error("[login]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
  });
}
