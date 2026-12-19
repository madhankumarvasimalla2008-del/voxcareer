"use client";

import Link from "next/link";
import { PageSkeleton } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { LiveMarketplace } from "@/features/marketplace/live-marketplace";
import { MarketplaceView } from "@/features/marketplace/marketplace-view";
import { useCareer } from "@/lib/store";

export default function WorkerDashboardPage() {
  const { hydrated, account, isGuest } = useCareer();
  if (!hydrated) return <PageSkeleton />;
  if (account && !isGuest) return <LiveMarketplace userId={account.id} expectedRole="worker" />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Link href="/worker/onboarding" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Open guided onboarding
        </Link>
      </div>
      <MarketplaceView />
    </div>
  );
}
