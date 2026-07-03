import { NextRequest, NextResponse } from "next/server";
import { resolveSalonOfferDisplay } from "@/lib/vmb/salon-offers/salon-offer-catalog-store";
import { getVmbTrialIdFromRequest } from "@/lib/vmb/trial-cookie";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ offerId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { offerId } = await context.params;
  const salonId = getVmbTrialIdFromRequest(request);

  if (!salonId || !offerId?.trim()) {
    return NextResponse.json({ ok: false, error: "Salon session and offer required" }, { status: 401 });
  }

  const display = await resolveSalonOfferDisplay(salonId, offerId.trim());
  if (!display) {
    return NextResponse.json({ ok: false, error: "Offer not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, display });
}
