"use client";

import { PageSkeleton } from "@/components/states";
import { LiveMarketplace } from "@/features/marketplace/live-marketplace";
import { MarketplaceView } from "@/features/marketplace/marketplace-view";
import { useCareer } from "@/lib/store";

export default function CompanyDashboardPage() {
  const { hydrated, account, isGuest } = useCareer();
  if (!hydrated) return <PageSkeleton />;
  if (account && !isGuest) return <LiveMarketplace userId={account.id} expectedRole="employer" />;
  return <MarketplaceView />;
}
