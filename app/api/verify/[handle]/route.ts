/**
 * Public Verification API
 * 
 * GET /api/verify/[handle]
 * 
 * Returns public verification status for a member.
 * No private data is exposed (no email, no challenge artifacts, no private profile data).
 * 
 * Response:
 * - verified: boolean
 * - isDoxed: boolean (reached 10+ trust units)
 * - trustUnitCount: number
 * - networkSize: number (total verified members)
 * - verifiedAt: ISO date string
 * - displayName: string | null (only if member has opted into public listing)
 */

import { NextResponse } from "next/server";
import { getVerificationData } from "@/lib/ledger/queries";

export async function GET(
  _request: Request,
  { params }: { params: { handle: string } }
) {
  try {
    const { handle } = params;

    if (!handle || handle.length < 2) {
      return NextResponse.json(
        { error: "Invalid handle", verified: false },
        { status: 400 }
      );
    }

    const data = await getVerificationData(handle);

    if (!data) {
      return NextResponse.json(
        { error: "Member not found", verified: false },
        { status: 404 }
      );
    }

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("Verification API error:", error);
    return NextResponse.json(
      { error: "Internal server error", verified: false },
      { status: 500 }
    );
  }
}
