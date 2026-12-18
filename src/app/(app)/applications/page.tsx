"use client";

import Link from "next/link";
import { ArrowRight, ClipboardList, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { DemoBadge, STATUS, StatusPill, useApplications, useJobs } from "@/features/jobs/components";
import { cn } from "@/lib/utils";

const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export default function ApplicationsPage() {
  const { applications, remove } = useApplications();
  const { hydrated, findJob } = useJobs();
  if (!hydrated) return <PageSkeleton />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader eyebrow="My applications" title="My applications"
        description="Every job you applied for, and what happens next."
        actions={<DemoBadge className="text-xs">Saved on this device only</DemoBadge>} />

      <p className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning">
        <strong>Demo:</strong> these applications are stored in this browser. They have <strong>not</strong> been sent to any employer.
      </p>

      {!applications.length ? (
        <EmptyState icon={<ClipboardList className="size-5" />} title="No applications yet"
          description="Find a job you like and tap Apply."
          action={<Link href="/jobs" className={buttonVariants({ variant: "ember", size: "xl" })}>Find jobs <ArrowRight /></Link>} />
      ) : (
        <ul className="space-y-3">
          {applications.map((a) => {
            const listed = !!findJob(a.job_id);
            return (
              <li key={a.id} className="rounded-2xl border border-border bg-card">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-col gap-3 p-5 sm:flex-row sm:items-center">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2"><StatusPill status={a.status} /><DemoBadge /></div>
                      <h2 className="mt-2 text-lg font-medium">{a.job_title}</h2>
                      <p className="text-sm text-muted-foreground">{a.employer} · Started {date(a.created_at)}</p>
                      <p className="mt-2 text-sm"><span className="font-medium">Next step:</span> <span className="text-muted-foreground">{STATUS[a.status].next}</span></p>
                    </div>
                    <span className={cn(buttonVariants({ variant: "outline", size: "xl" }), "pointer-events-none")}>
                      <span className="group-open:hidden">View details</span><span className="hidden group-open:inline">Hide details</span>
                    </span>
                  </summary>
                  <div className="grid gap-5 border-t border-border p-5 sm:grid-cols-2">
                    <div>
                      <h3 className="text-sm font-medium">Status history</h3>
                      <ol className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                        {a.history.map((h, i) => <li key={i}>{date(h.at)} · {STATUS[h.status].label}</li>)}
                      </ol>
                    </div>
                    <div>
                      <h3 className="text-sm font-medium">What you agreed to share</h3>
                      {a.consent_at ? (
                        <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                          <li>Name: {a.shared.name}</li>
                          <li>Skills: {a.shared.skills.join(", ") || "none confirmed"}</li>
                          {a.shared.phone && <li>Phone: {a.shared.phone}</li>}
                          {a.shared.email && <li>Email: {a.shared.email}</li>}
                          <li>Agreed on {date(a.consent_at)}</li>
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">Nothing yet. You have not agreed to share anything.</p>}
                    </div>
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      {listed && (
                        <Link href={`/jobs/${a.job_id}`} className={buttonVariants({ variant: a.status === "draft" ? "ember" : "outline", size: "xl" })}>
                          {a.status === "draft" ? "Finish application" : "View job"}
                        </Link>
                      )}
                      <Button variant="destructive" size="xl" onClick={() => { remove(a.id); toast.success("Application removed from this device"); }}>
                        <Trash2 /> {a.status === "draft" ? "Delete draft" : "Remove"}
                      </Button>
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
