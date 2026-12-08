import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDemoStats, findAnchorUser } from "@/lib/demo/seed-service";
import { DEFAULT_ANCHOR_HANDLE } from "@/lib/demo/seed-data";

const isAdmin = (role: string) => role === "founder" || role === "admin";

export async function GET() {
  const user = await getCurrentUser();
  
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stats = await getDemoStats();
  const anchorCheck = await findAnchorUser(DEFAULT_ANCHOR_HANDLE);
  
  return NextResponse.json({
    ...stats,
    defaultAnchorHandle: DEFAULT_ANCHOR_HANDLE,
    anchorExists: anchorCheck.exists,
    anchorName: anchorCheck.exists ? `${anchorCheck.firstName} ${anchorCheck.lastName}` : null,
  });
}
