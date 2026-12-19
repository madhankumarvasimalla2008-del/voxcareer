import { Suspense } from "react";
import { AccountBanners } from "@/components/account";
import { AppNav } from "@/components/app-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Suspense: usePathname is runtime data on dynamic routes like /jobs/[id] */}
      <Suspense fallback={<div className="h-14 border-b border-border" />}><AppNav /></Suspense>
      <div className="px-4 md:px-6"><AccountBanners /></div>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-8 md:px-6 md:pb-16 md:pt-12">{children}</main>
    </>
  );
}
