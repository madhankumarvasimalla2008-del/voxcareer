"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Bookmark, BookmarkCheck, Briefcase, CircleAlert, Clock, FlaskConical, MapPin, ShieldQuestion, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";
import { DEMO_JOBS } from "./demo-jobs";
import { formatSalary, PERIOD_LABEL, type Match } from "./matching";
import { EMPLOYMENT_TYPES, type ApplicationStatus, type JobApplication, type JobListing } from "./types";

/* ---------- state hooks (on top of the existing CareerProvider store) ---------- */

export function useJobs() {
  const { employerJobs, hydrated } = useCareer();
  const jobs = [...employerJobs, ...DEMO_JOBS];
  return { jobs, hydrated, findJob: (id: string) => jobs.find((j) => j.id === id) };
}

export function useApplications() {
  const { applications, update, profile, prefs } = useCareer();
  const now = () => new Date().toISOString();

  /** Creates or updates the candidate's application for a job. consent=false keeps it a draft. */
  const save = (job: JobListing, shared: JobApplication["shared"], consent: boolean) => {
    const consentText = consent ? `${CONSENT_TEXT}${shared.phone || shared.email ? ` ${CONTACT_CONSENT_TEXT}` : ""}` : undefined;
    const status: ApplicationStatus = consent ? "submitted" : "draft";
    update((s) => {
      const existing = s.applications.find((a) => a.job_id === job.id);
      const t = now();
      const app: JobApplication = existing
        ? { ...existing, shared, status, updated_at: t, consent_at: consent ? t : null, consent_text: consentText,
            history: existing.status === status ? existing.history : [...existing.history, { status, at: t }] }
        : { id: `app-${crypto.randomUUID().slice(0, 8)}`, job_id: job.id, job_title: job.title, employer: job.employer,
            status, created_at: t, updated_at: t, history: [{ status, at: t }], consent_at: consent ? t : null, consent_text: consentText,
            shared, delivered_at: null, demo: true };
      return { applications: [app, ...s.applications.filter((a) => a.id !== app.id)] };
    });
  };

  const setStatus = (id: string, status: ApplicationStatus) =>
    update((s) => ({
      applications: s.applications.map((a) =>
        a.id === id && a.status !== status ? { ...a, status, updated_at: now(), history: [...a.history, { status, at: now() }] } : a),
    }));

  const remove = (id: string) => update((s) => ({ applications: s.applications.filter((a) => a.id !== id) }));

  return { applications, save, setStatus, remove, profile, prefs, forJob: (jobId: string) => applications.find((a) => a.job_id === jobId) };
}

export function useSavedJobs() {
  const { savedJobs, update } = useCareer();
  return {
    savedJobs,
    isSaved: (id: string) => savedJobs.includes(id),
    toggle: (id: string) =>
      update((s) => ({ savedJobs: s.savedJobs.includes(id) ? s.savedJobs.filter((x) => x !== id) : [...s.savedJobs, id] })),
  };
}

/* ---------- labels ---------- */

export const CONSENT_TEXT = "I agree to share the details above with this employer for this job.";
const CONTACT_CONSENT_TEXT = "Also share my phone number and email.";

export const STATUS: Record<ApplicationStatus, { label: string; next: string; tone: string }> = {
  draft: { label: "Draft", next: "Not sent yet. Open it and say yes to apply.", tone: "bg-secondary text-muted-foreground" },
  submitted: { label: "Submitted (demo)", next: "Saved on this device only. No employer has received it.", tone: "bg-ember/15 text-ember-ink" },
  under_review: { label: "Under review", next: "The employer is looking at it. Keep your phone near you.", tone: "bg-warning/15 text-warning" },
  shortlisted: { label: "Shortlisted", next: "Good news. Get your ID and documents ready.", tone: "bg-success/15 text-success-ink" },
  interview_scheduled: { label: "Interview scheduled", next: "Practise with Vox before your interview.", tone: "bg-success/15 text-success-ink" },
  rejected: { label: "Not selected", next: "Don't give up. Look at other jobs that match your skills.", tone: "bg-destructive/10 text-destructive" },
  selected: { label: "Selected", next: "Congratulations! Wait for the employer to contact you.", tone: "bg-success/20 text-success-ink" },
};

export const typeLabel = (t: JobListing["employment_type"]) => EMPLOYMENT_TYPES.find((e) => e.id === t)?.label ?? t;

/* ---------- small display pieces ---------- */

export function DemoBadge({ className, children = "DEMO" }: { className?: string; children?: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-warning", className)}>
      <FlaskConical className="size-3" aria-hidden /> {children}
    </span>
  );
}

export function VerifiedBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 text-xs text-success"><BadgeCheck className="size-3.5" /> Verified employer</span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ShieldQuestion className="size-3.5" /> Employer not verified</span>
  );
}

export function StatusPill({ status }: { status: ApplicationStatus }) {
  return <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", STATUS[status].tone)}>{STATUS[status].label}</span>;
}

export function Salary({ job, large }: { job: JobListing; large?: boolean }) {
  return (
    <p className={cn("font-semibold tabular-nums text-foreground", large ? "text-2xl md:text-3xl" : "text-lg")}>
      {formatSalary(job)} <span className="text-sm font-normal text-muted-foreground">per {PERIOD_LABEL[job.salary_period]}</span>
    </p>
  );
}

/** Browser text-to-speech (Web Speech API). Separate from the ElevenLabs agent; works offline in most browsers. */
export function ReadAloud({ text, lang = "en", label = "Read aloud", className }: { text: string; lang?: string; label?: string; className?: string }) {
  const [speaking, setSpeaking] = useState(false);
  const toggle = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.error("Read aloud is not available in this browser.");
      return;
    }
    speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.onend = u.onerror = () => setSpeaking(false);
    speechSynthesis.speak(u);
    setSpeaking(true);
  };
  return (
    <Button variant="outline" size="xl" onClick={toggle} aria-pressed={speaking} className={className}>
      {speaking ? <VolumeX /> : <Volume2 />} {speaking ? "Stop" : label}
    </Button>
  );
}

export function SaveJobButton({ id, withLabel }: { id: string; withLabel?: boolean }) {
  const { isSaved, toggle } = useSavedJobs();
  const saved = isSaved(id);
  return (
    <Button variant="outline" size={withLabel ? "xl" : "icon-lg"} aria-pressed={saved} aria-label={withLabel ? undefined : saved ? "Remove from saved jobs" : "Save job"}
      onClick={() => { toggle(id); toast.success(saved ? "Removed from saved jobs" : "Job saved"); }}
      className={withLabel ? undefined : "size-12 rounded-full"}>
      {saved ? <BookmarkCheck className="text-ember" /> : <Bookmark />} {withLabel && (saved ? "Saved" : "Save job")}
    </Button>
  );
}

/* ---------- match explanation ---------- */

export function MatchSummary({ match, total }: { match: Match; total: number }) {
  if (!total) return null;
  return (
    <p className="text-sm">
      <span className="font-medium text-foreground">{match.confirmed.length} of {total}</span>{" "}
      <span className="text-muted-foreground">skills confirmed</span>
      {match.unconfirmed.length > 0 && <span className="text-muted-foreground"> · {match.unconfirmed.length} to confirm</span>}
    </p>
  );
}

export function SkillRow({ items, tone, label }: { items: string[]; tone: string; label: string }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((s) => <li key={s} className={cn("rounded-full px-2.5 py-1 text-sm", tone)}>{s}</li>)}
      </ul>
    </div>
  );
}

export function MatchDetails({ match }: { match: Match }) {
  return (
    <div className="space-y-4">
      <SkillRow items={match.confirmed} tone="bg-success/15 text-success-ink" label="You have (confirmed)" />
      <SkillRow items={match.unconfirmed} tone="bg-warning/15 text-warning" label="You said this, please confirm" />
      <SkillRow items={match.missing} tone="bg-secondary text-muted-foreground" label="Not yet recorded" />
      <ul className="space-y-1.5 text-sm text-muted-foreground">
        {match.reasons.map((r) => <li key={r} className="flex gap-2"><CircleAlert className="mt-0.5 size-4 shrink-0" />{r}</li>)}
      </ul>
      {match.unconfirmed.length > 0 && (
        <Link href="/profile" className="inline-flex text-sm font-medium text-ember-ink hover:underline">Confirm skills on my profile →</Link>
      )}
    </div>
  );
}

/* ---------- job card ---------- */

export function JobCard({ job, match }: { job: JobListing; match?: Match }) {
  return (
    <article className="flex flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-foreground/20">
      <div className="flex flex-wrap items-center gap-2">
        {job.demo_listing && <DemoBadge />}
        {job.source === "employer" && <span className="text-[11px] text-muted-foreground">Posted in employer demo portal</span>}
      </div>
      <h3 className="mt-2 text-lg font-medium leading-snug">
        <Link href={`/jobs/${job.id}`} className="hover:underline">{job.title}</Link>
      </h3>
      <p className="text-sm text-muted-foreground">{job.employer}</p>
      <div className="mt-3"><Salary job={job} /></div>
      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
        <li className="flex items-center gap-2"><MapPin className="size-4 shrink-0" aria-hidden /> {job.location}</li>
        <li className="flex items-center gap-2"><Briefcase className="size-4 shrink-0" aria-hidden /> {typeLabel(job.employment_type)} · {job.category}</li>
        <li className="flex items-center gap-2"><Clock className="size-4 shrink-0" aria-hidden />
          {job.experience_required ? `${job.experience_required}+ year${job.experience_required > 1 ? "s" : ""} experience` : "No experience needed"}</li>
      </ul>
      {match && <div className="mt-3"><MatchSummary match={match} total={job.required_skills.length} /></div>}
      <div className="mt-auto flex items-center gap-2 pt-5">
        <Link href={`/jobs/${job.id}`} className={cn(buttonVariants({ variant: "ember", size: "xl" }), "h-12 flex-1 text-base")}>
          View &amp; apply
        </Link>
        <SaveJobButton id={job.id} />
      </div>
    </article>
  );
}

/* ---------- apply with consent ---------- */

export function ApplyDialog({ job, open, onOpenChange, needs }: { job: JobListing; open: boolean; onOpenChange: (o: boolean) => void; needs?: string[] }) {
  const { save, profile, prefs, forJob } = useApplications();
  const existing = forJob(job.id);
  const [name, setName] = useState(existing?.shared.name || profile?.personal.name || prefs.name);
  const [consent, setConsent] = useState(false);
  const [shareContact, setShareContact] = useState(false);
  const skills = (profile?.skills ?? []).filter((s) => s.confirmed).map((s) => s.name);
  const p = profile?.personal;
  const contactAvailable = !!p?.confirmed && !!(p.phone || p.email);

  const shared = (): JobApplication["shared"] => ({
    name: name.trim(), skills,
    ...(shareContact && contactAvailable ? { phone: p!.phone || undefined, email: p!.email || undefined } : {}),
  });
  const done = (consented: boolean) => {
    save(job, shared(), consented);
    onOpenChange(false);
    toast.success(consented ? "Application saved (demo)" : "Draft saved", {
      description: consented ? "Stored on this device only. No employer has received it." : "You can finish it from My applications.",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Apply for {job.title}?</DialogTitle>
          <DialogDescription>{job.employer}</DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
          <strong>Demo only.</strong> Your application is saved on this device. It is <strong>not</strong> sent to any employer.
        </div>
        {needs && needs.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">What this job needs</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{needs.map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          Your name
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-12 text-base" autoComplete="name" />
        </label>
        <div className="text-sm">
          <p className="font-medium">What the employer would see</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
            <li>Your name</li>
            <li>{skills.length ? `Your confirmed skills: ${skills.join(", ")}` : "No confirmed skills yet"}</li>
            {shareContact && contactAvailable && <li>Your phone and email</li>}
          </ul>
        </div>
        <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5 accent-[var(--ember)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{CONSENT_TEXT}</span>
        </label>
        {contactAvailable && (
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 accent-[var(--ember)]" checked={shareContact} onChange={(e) => setShareContact(e.target.checked)} />
            <span>{CONTACT_CONSENT_TEXT}</span>
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" size="xl" disabled={!name.trim()} onClick={() => done(false)}>Save as draft</Button>
          <Button variant="ember" size="xl" disabled={!consent || !name.trim()} onClick={() => done(true)}>Yes, apply (demo)</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
