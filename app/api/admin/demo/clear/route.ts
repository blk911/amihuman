import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { clearDemoData } from "@/lib/demo/seed-service";

const isAdmin = (role: string) => role === "founder" || role === "admin";

export async function DELETE() {
  const user = await getCurrentUser();
  
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await clearDemoData();

  if (!result.success) {
    return NextResponse.json({ error: result.error || "Failed to clear demo data" }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    membersDeleted: result.membersDeleted,
    invitesDeleted: result.invitesDeleted,
    triadsDeleted: result.triadsDeleted,
  });
}
