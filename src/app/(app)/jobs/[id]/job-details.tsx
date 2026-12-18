"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Briefcase, CheckCircle2, Clock, FileCheck2, MapPin, MessageCircleOff, Phone, SearchX } from "lucide-react";
import { Card, EmptyState } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  ApplyDialog, DemoBadge, MatchDetails, ReadAloud, Salary, SaveJobButton, StatusPill, typeLabel, useApplications, useJobs,
} from "@/features/jobs/components";
import { formatSalary, matchJob, PERIOD_LABEL } from "@/features/jobs/matching";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";

export function JobDetails() {
  const { id } = useParams<{ id: string }>();
  const { findJob, hydrated } = useJobs();
  const { profile, prefs, jobPrefs } = useCareer();
  const { forJob } = useApplications();
  const [applying, setApplying] = useState(false);
  if (!hydrated) return <PageSkeleton />;

  const job = findJob(decodeURIComponent(id));
  if (!job) {
    return (
      <EmptyState icon={<SearchX className="size-5" />} title="Job not found"
        description="This listing may have been removed from the employer demo portal."
        action={<Link href="/jobs" className={buttonVariants({ variant: "ember", size: "xl" })}>See all jobs</Link>} />
    );
  }

  const app = forJob(job.id);
  const match = matchJob(job, profile, jobPrefs);
  const years = job.experience_required;
  const spoken = `${job.title} at ${job.employer}. Pay: ${formatSalary(job)} per ${PERIOD_LABEL[job.salary_period]}. Place: ${job.location}. ${typeLabel(job.employment_type)}. ${job.description} Skills needed: ${job.required_skills.join(", ")}. ${years ? `${years} years of experience needed.` : "No experience needed."}${job.demo_listing ? " This is a demo listing, not a real job." : ""}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/jobs" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All jobs</Link>

      {job.demo_listing && (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning">
          <DemoBadge />
          <p>This is a <strong>fictional demo listing</strong>. It is not a real vacancy and the employer has not been verified.</p>
        </div>
      )}

      <header className="space-y-3">
        <h1 className="text-3xl font-medium md:text-4xl">{job.title}</h1>
        <p className="text-lg text-muted-foreground">{job.employer}</p>
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          {job.verified_employer ? <><CheckCircle2 className="size-4 text-success" /> Verified employer</> : <>Employer verification: <strong className="font-medium text-foreground">not verified</strong></>}
        </p>
      </header>

      <Card className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <p className="text-sm text-muted-foreground">Pay</p>
          <Salary job={job} large />
        </div>
        <Fact icon={MapPin} label="Work location" value={job.location} />
        <Fact icon={Briefcase} label="Type of work" value={`${typeLabel(job.employment_type)} · ${job.category}`} />
        <Fact icon={Clock} label="Experience" value={years ? `${years}+ year${years > 1 ? "s" : ""}` : "No experience needed"} />
        {job.working_hours && <Fact icon={Clock} label="Working hours" value={job.working_hours} />}
      </Card>

      {/* Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {app && app.status !== "draft" ? (
          <div className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card px-5">
            <StatusPill status={app.status} />
            <Link href="/applications" className="text-sm font-medium underline-offset-4 hover:underline">View my application</Link>
          </div>
        ) : (
          <Button variant="ember" size="xl" className="h-14 px-8 text-lg" onClick={() => setApplying(true)}>
            {app ? "Finish application" : "Apply now"}
          </Button>
        )}
        <SaveJobButton id={job.id} withLabel />
        <ReadAloud text={spoken} lang={prefs.language} label="Read this job aloud" />
      </div>

      {/* Ask Vox: honest about not being connected */}
      <div className="flex items-start gap-3 rounded-2xl border border-dashed border-border p-4 text-sm">
        <MessageCircleOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div>
          <Button variant="outline" size="lg" disabled aria-describedby="ask-vox-note">Ask Vox about this job</Button>
          <p id="ask-vox-note" className="mt-2 text-muted-foreground">
            Coming soon. Vox can&apos;t see job details yet, so this button is turned off. Use “Read this job aloud” instead.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Section title="About the job"><p className="text-muted-foreground">{job.description}</p></Section>
          {job.responsibilities?.length ? (
            <Section title="What you will do">
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{job.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
            </Section>
          ) : null}
          <Section title="Skills needed">
            <ul className="flex flex-wrap gap-2">{job.required_skills.map((s) => <li key={s} className="rounded-full bg-secondary px-3 py-1 text-sm">{s}</li>)}</ul>
          </Section>
          <Section title="To apply you need">
            <ul className="space-y-1.5 text-muted-foreground">
              <li className="flex gap-2"><FileCheck2 className="mt-0.5 size-4 shrink-0" /> Your agreement to share your name and confirmed skills</li>
              {(job.application_requirements ?? []).map((r) => <li key={r} className="flex gap-2"><FileCheck2 className="mt-0.5 size-4 shrink-0" /> {r}</li>)}
            </ul>
          </Section>
          {job.contact && (
            <Section title="Employer contact">
              <p className="flex items-center gap-2 text-muted-foreground"><Phone className="size-4" /> {job.contact}</p>
            </Section>
          )}
        </div>
        <Card className={cn("h-fit")}>
          <h2 className="font-medium">How well you match</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            {profile ? "Only skills you have confirmed count." : "Talk to Vox to build your profile, then we can compare."}
          </p>
          {profile ? <MatchDetails match={match} /> : <Link href="/interview" className={buttonVariants({ variant: "outline", size: "xl" })}>Talk to Vox</Link>}
        </Card>
      </div>

      <ApplyDialog key={applying ? "open" : "closed"} job={job} open={applying} onOpenChange={setApplying} />
    </div>
  );
}

function Fact({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div><p className="text-sm text-muted-foreground">{label}</p><p className="font-medium">{value}</p></div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h2 className="mb-2 text-lg font-medium">{title}</h2>{children}</section>;
}
