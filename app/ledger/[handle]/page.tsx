/**
 * Human Ledger - Public Verification Page
 * 
 * /ledger/[handle]
 * 
 * Public, read-only view of a member's verification status and lineage.
 * Shows:
 * - Verification status (Doxed / In Progress)
 * - Trust unit count and progress
 * - Invite lineage (who invited them, up the chain)
 * - Trust units (triads)
 * - People they invited (one layer down)
 * 
 * All members are clickable to navigate the tree.
 * Anonymous members show as "Verified member" without name/link.
 * 
 * Structured for future host-based routing (thehumanledger.net)
 */

import { notFound } from "next/navigation";
import { getLedgerProfile, getNetworkSize } from "@/lib/ledger/queries";
import { LedgerPageClient } from "./LedgerPageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { handle: string } }) {
  const profile = await getLedgerProfile(params.handle);
  
  if (!profile) {
    return {
      title: "Member Not Found | The Human Ledger",
      description: "This member was not found in The Human Ledger.",
    };
  }

  const displayName = profile.member.displayName || "Verified Member";
  const status = profile.member.isDoxed ? "Doxed" : "In Progress";

  return {
    title: `${displayName} | The Human Ledger`,
    description: `${displayName} is a verified human on AMIHUMAN.NET. Status: ${status}. ${profile.member.trustUnitCount} trust units. Network of ${profile.networkSize.toLocaleString()}.`,
    openGraph: {
      title: `${displayName} | The Human Ledger`,
      description: `Verified human · ${status} · ${profile.member.trustUnitCount} trust units`,
      type: "profile",
    },
  };
}

export default async function LedgerPage({ params }: { params: { handle: string } }) {
  const profile = await getLedgerProfile(params.handle);

  if (!profile) {
    notFound();
  }

  return <LedgerPageClient profile={profile} />;
}
