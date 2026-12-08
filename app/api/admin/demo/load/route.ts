import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { loadDemoNetwork, findAnchorUser } from "@/lib/demo/seed-service";
import { DEFAULT_ANCHOR_HANDLE } from "@/lib/demo/seed-data";

const isAdmin = (role: string) => role === "founder" || role === "admin";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let anchorHandle = DEFAULT_ANCHOR_HANDLE;
  
  try {
    const body = await request.json();
    if (body.anchorHandle && typeof body.anchorHandle === "string") {
      anchorHandle = body.anchorHandle.toLowerCase().trim();
    }
  } catch {
    // No body or invalid JSON — use default
  }

  const result = await loadDemoNetwork(user.id, anchorHandle);

  if (!result.success) {
    return NextResponse.json(
      { 
        error: result.error || "Failed to load demo network",
        anchorHandle: result.anchorHandle,
      }, 
      { status: result.error?.includes("not found") ? 400 : 500 }
    );
  }

  return NextResponse.json({
    success: true,
    membersCreated: result.membersCreated,
    triadsCreated: result.triadsCreated,
    invitesCreated: result.invitesCreated,
    scenariosCreated: result.scenariosCreated,
    anchorHandle: result.anchorHandle,
    anchorTrustUnits: result.anchorTrustUnits,
  });
}
