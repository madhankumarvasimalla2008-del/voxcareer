"use client";

import Link from "next/link";
import { Mic, Sparkles } from "lucide-react";
import { EmptyState } from "./brand";
import { Button, buttonVariants } from "./ui/button";
import { useCareer } from "@/lib/store";

export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading">
      <div className="h-10 w-72 rounded-lg bg-secondary" />
      <div className="h-4 w-96 max-w-full rounded bg-secondary" />
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-40 rounded-2xl bg-card" />)}
      </div>
    </div>
  );
}

/** Shown on profile/resume/dashboard before any interview has happened. */
export function NoProfile({ what }: { what: string }) {
  const { loadDemo } = useCareer();
  return (
    <EmptyState
      icon={<Mic className="size-5" />}
      title={`No ${what} yet`}
      description="Have a short voice interview with Vox and we'll build it for you — or load a sample profile to explore."
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/interview" className={buttonVariants({ variant: "ember", size: "xl" })}><Mic /> Start interview</Link>
          <Button variant="outline" size="xl" onClick={loadDemo}><Sparkles /> Load demo profile</Button>
        </div>
      }
    />
  );
}
