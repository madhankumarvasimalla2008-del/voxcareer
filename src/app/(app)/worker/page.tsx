"use client";

import Link from "next/link";
import { ArrowRight, Building2, ClipboardList, Mic, PhoneOff, Search, Sparkles } from "lucide-react";
import { Card, Eyebrow } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { JobCard, ReadAloud, useJobs } from "@/features/jobs/components";
import { rankJobs } from "@/features/jobs/matching";
import { completion, useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";

export default function WorkerHub() {
  const { profile, prefs, applications, jobPrefs, workerOnboarding } = useCareer();
  const { jobs, hydrated } = useJobs();
  if (!hydrated) return <PageSkeleton />;
  const resumeDraft = workerOnboarding && !workerOnboarding.completedAt ? workerOnboarding : null;

  const name = (profile?.personal.name || prefs.name).split(" ")[0];
  const confirmedSkills = (profile?.skills ?? []).filter((s) => s.confirmed);
  const pct = completion(profile);
  const suggested = profile ? rankJobs(jobs, profile, jobPrefs).filter((r) => r.match.confirmed.length > 0).slice(0, 3) : [];
  const active = applications.filter((a) => a.status !== "draft").length;
  const welcome = `Hello${name ? ` ${name}` : ""}. What do you want to do today? You can talk to Vox, find jobs, see your applications, or see your skills.`;

  const tiles = [
    { href: "/interview", icon: Mic, title: "Talk to Vox", hint: "Tell Vox about your work", primary: true },
    { href: "/find-work", icon: Search, title: "Find work", hint: "Tell Vox what work you want" },
    { href: "/applications", icon: ClipboardList, title: "My applications", hint: applications.length ? `${active} applied · ${applications.length - active} draft` : "None yet" },
    { href: "/profile", icon: Sparkles, title: "My skills", hint: profile ? `${confirmedSkills.length} confirmed` : "Talk to Vox first" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="space-y-4">
        <Eyebrow>Worker hub</Eyebrow>
        <h1 className="text-3xl font-medium md:text-4xl">
          Hello{name && <>, <span className="font-heading italic font-normal text-ember">{name}</span></>}.
        </h1>
        <p className="text-lg text-muted-foreground">What do you want to do today?</p>
        <ReadAloud text={welcome} lang={prefs.language} label="Listen" />
      </div>

      <nav aria-label="Worker actions" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(({ href, icon: Icon, title, hint, primary }) => (
          <Link key={href} href={href}
            className={cn("flex min-h-40 flex-col justify-between rounded-2xl border p-5 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              primary ? "border-ember bg-ember text-ember-foreground hover:bg-ember/90" : "border-border bg-card hover:border-foreground/30")}>
            <span className={cn("grid size-14 place-items-center rounded-full", primary ? "bg-ember-foreground/15" : "bg-secondary text-ember")}>
              <Icon className="size-7" aria-hidden />
            </span>
            <span>
              <span className="block text-lg font-semibold leading-tight">{title}</span>
              <span className={cn("mt-1 block text-sm", primary ? "text-ember-foreground" : "text-muted-foreground")}>{hint}</span>
            </span>
          </Link>
        ))}
      </nav>

      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
        <PhoneOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <p className="text-muted-foreground">
          <strong className="text-foreground">Voice works in this browser.</strong> Tap “Talk to Vox” and allow the microphone.
          Phone-call and WhatsApp access are <strong className="text-foreground">not available yet</strong>.
        </p>
      </div>

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <h2 className="text-lg font-medium">
            {resumeDraft ? `Resume your guided skill setup (Step ${Math.min(resumeDraft.step + 1, 12)} of 12)` : `Your profile is ${pct}% confirmed`}
          </h2>
          <Progress value={resumeDraft ? Math.round(((resumeDraft.step + 1) / 12) * 100) : pct} className="mt-3" aria-label={resumeDraft ? "Onboarding progress" : `Profile ${pct}% confirmed`} />
          <p className="mt-2 text-sm text-muted-foreground">
            {resumeDraft
              ? "Your answers are saved. Continue with buttons, text, or voice — no microphone needed."
              : profile
                ? "Confirmed details are the only ones we use to match you with jobs."
                : "Use our guided step-by-step setup or talk to Vox to build your profile."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/worker/onboarding" className={buttonVariants({ variant: resumeDraft ? "ember" : "outline", size: "xl" })}>
            {resumeDraft ? "Resume setup" : "Guided setup"} <ArrowRight />
          </Link>
          {profile && !resumeDraft && (
            <Link href="/profile" className={buttonVariants({ variant: "outline", size: "xl" })}>
              Check my details
            </Link>
          )}
        </div>
      </Card>

      <section aria-labelledby="h-suggested" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 id="h-suggested" className="text-xl font-medium">Suggested jobs</h2>
          <Link href="/jobs" className="text-sm font-medium text-ember-ink hover:underline">See all</Link>
        </div>
        {suggested.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {suggested.map(({ job, match }) => <JobCard key={job.id} job={job} match={match} />)}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-border p-6 text-muted-foreground">
            {profile ? "No demo job matches your confirmed skills yet. Confirm more skills on your profile, or browse all jobs." : "Talk to Vox and confirm your skills to see suggested jobs."}
          </p>
        )}
      </section>

      <p className="flex items-center gap-2 border-t border-border pt-6 text-sm text-muted-foreground">
        <Building2 className="size-4" /> Are you an employer?{" "}
        <Link href="/employer" className="font-medium text-foreground underline-offset-4 hover:underline">Employer demo portal</Link>
      </p>
    </div>
  );
}
