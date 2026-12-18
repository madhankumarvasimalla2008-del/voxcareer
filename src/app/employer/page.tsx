"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Briefcase, Plus, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { Card, Eyebrow, Logo } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { ThemeToggle } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DemoBadge, Salary, STATUS, StatusPill, typeLabel, useApplications } from "@/features/jobs/components";
import { APPLICATION_STATUSES, CATEGORIES, EMPLOYMENT_TYPES, type ApplicationStatus, type JobListing } from "@/features/jobs/types";
import { useCareer } from "@/lib/store";

const field = "h-12 text-base";
const select = "h-12 w-full rounded-lg border border-input bg-background px-3 text-base";

export default function EmployerPortal() {
  const { employerJobs, update, hydrated } = useCareer();
  const { applications, setStatus } = useApplications();
  const [error, setError] = useState("");

  // Employers only ever see applications the candidate consented to (never drafts).
  const received = (jobId: string) => applications.filter((a) => a.job_id === jobId && a.status !== "draft" && a.consent_at);
  const totalApplicants = employerJobs.reduce((n, j) => n + received(j.id).length, 0);
  const shortlisted = employerJobs.flatMap((j) => received(j.id)).filter((a) => ["shortlisted", "interview_scheduled", "selected"].includes(a.status)).length;

  const post = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const min = Number(s("salary_min")), max = Number(s("salary_max"));
    const skills = s("skills").split(",").map((x) => x.trim()).filter(Boolean);
    if (!(min > 0) || !(max > 0) || min > max) return setError("Enter a salary range where the minimum is not more than the maximum.");
    if (!skills.length) return setError("Add at least one required skill.");
    setError("");
    const job: JobListing = {
      id: `emp-${crypto.randomUUID().slice(0, 8)}`, title: s("title"), employer: s("company"), location: s("location"),
      salary_min: min, salary_max: max, salary_period: s("salary_period") as JobListing["salary_period"],
      employment_type: s("employment_type") as JobListing["employment_type"], category: s("category") as JobListing["category"],
      description: s("description"), required_skills: skills, experience_required: Math.max(0, Number(s("experience")) || 0),
      contact: s("contact"), working_hours: s("working_hours") || undefined,
      verified_employer: false, demo_listing: true, source: "employer",
    };
    update((st) => ({ employerJobs: [job, ...st.employerJobs] }));
    e.currentTarget.reset();
    toast.success("Demo job posted", { description: "It now appears in Find jobs on this device, marked DEMO." });
  };

  const removeJob = (id: string) => {
    update((st) => ({ employerJobs: st.employerJobs.filter((j) => j.id !== id) }));
    toast.success("Demo job removed");
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:px-6">
          <Logo />
          <span className="hidden rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:inline">Employer</span>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/worker" className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Worker app</Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 md:px-6 md:py-12">
        {!hydrated ? <PageSkeleton /> : (
          <>
            <div className="space-y-3">
              <Eyebrow>Employer portal</Eyebrow>
              <h1 className="text-3xl font-medium md:text-4xl">Employer demo portal</h1>
              <div className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning">
                <DemoBadge />
                <p>
                  There are no employer accounts, sign-in or verification yet. Jobs and applications live in <strong>this browser only</strong>.
                  Candidate details appear only when the candidate agreed to share them.
                </p>
              </div>
            </div>

            {/* Overview */}
            <div className="grid grid-cols-3 gap-3">
              <Stat icon={Briefcase} label="Demo jobs posted" value={employerJobs.length} />
              <Stat icon={Users} label="Applicants" value={totalApplicants} />
              <Stat icon={UserRound} label="Shortlisted or further" value={shortlisted} />
            </div>

            <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
              {/* Post a job */}
              <Card>
                <h2 className="text-lg font-medium">Post a job</h2>
                <p className="mt-1 text-sm text-muted-foreground">All fields marked * are required.</p>
                <form onSubmit={post} className="mt-5 grid gap-4">
                  <L label="Job title *"><Input name="title" required className={field} placeholder="e.g. Electrician" /></L>
                  <L label="Company name *"><Input name="company" required className={field} /></L>
                  <L label="Job location *"><Input name="location" required className={field} placeholder="City, or Remote" /></L>
                  <div className="grid grid-cols-2 gap-3">
                    <L label="Lowest pay (₹) *"><Input name="salary_min" type="number" min={1} required inputMode="numeric" className={field} /></L>
                    <L label="Highest pay (₹) *"><Input name="salary_max" type="number" min={1} required inputMode="numeric" className={field} /></L>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <L label="Pay is per *">
                      <select name="salary_period" required className={select} defaultValue="month">
                        <option value="month">Month</option><option value="day">Day</option><option value="hour">Hour</option>
                      </select>
                    </L>
                    <L label="Employment type *">
                      <select name="employment_type" required className={select}>
                        {EMPLOYMENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                      </select>
                    </L>
                  </div>
                  <L label="Category *">
                    <select name="category" required className={select}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                  </L>
                  <L label="Description *"><Textarea name="description" required rows={3} className="text-base" /></L>
                  <L label="Required skills * (separate with commas)"><Input name="skills" required className={field} placeholder="e.g. House wiring, Safety" /></L>
                  <div className="grid grid-cols-2 gap-3">
                    <L label="Years of experience *"><Input name="experience" type="number" min={0} defaultValue={0} required inputMode="numeric" className={field} /></L>
                    <L label="Working hours"><Input name="working_hours" className={field} placeholder="e.g. 9 am – 6 pm" /></L>
                  </div>
                  <L label="Contact details *"><Input name="contact" required className={field} placeholder="Phone or email for applicants" /></L>
                  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                  <Button type="submit" variant="ember" size="xl" className="h-12"><Plus /> Post demo job</Button>
                </form>
              </Card>

              {/* Listings + applications */}
              <section aria-labelledby="h-listings" className="space-y-4">
                <h2 id="h-listings" className="text-lg font-medium">Your demo jobs</h2>
                {!employerJobs.length && (
                  <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">No jobs yet. Post one with the form.</p>
                )}
                {employerJobs.map((j) => {
                  const apps = received(j.id);
                  return (
                    <Card key={j.id} className="space-y-4 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <DemoBadge />
                          <h3 className="mt-2 font-medium"><Link href={`/jobs/${j.id}`} className="hover:underline">{j.title}</Link></h3>
                          <p className="text-sm text-muted-foreground">{j.employer} · {j.location} · {typeLabel(j.employment_type)}</p>
                          <Salary job={j} />
                        </div>
                        <Button variant="destructive" size="icon-lg" aria-label={`Remove ${j.title}`} onClick={() => removeJob(j.id)}><Trash2 /></Button>
                      </div>
                      <p className="text-sm font-medium">{apps.length} applicant{apps.length === 1 ? "" : "s"}</p>
                      <ul className="space-y-3">
                        {apps.map((a) => (
                          <li key={a.id} className="rounded-xl border border-border p-4 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-medium">{a.shared.name}</p>
                              <StatusPill status={a.status} />
                            </div>
                            <p className="mt-1 text-muted-foreground">Confirmed skills: {a.shared.skills.join(", ") || "none"}</p>
                            {a.shared.phone || a.shared.email ? (
                              <p className="text-muted-foreground">Contact: {[a.shared.phone, a.shared.email].filter(Boolean).join(" · ")}</p>
                            ) : <p className="text-muted-foreground">Contact details not shared by the candidate.</p>}
                            <label className="mt-3 grid gap-1 text-xs font-medium text-muted-foreground">Change status
                              <select className={select} value={a.status}
                                onChange={(e) => { setStatus(a.id, e.target.value as ApplicationStatus); toast.success("Status updated (demo)"); }}>
                                {APPLICATION_STATUSES.filter((s) => s !== "draft").map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                              </select>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  );
                })}
              </section>
            </div>
          </>
        )}
      </main>
    </>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-medium">{label}{children}</label>;
}

function Stat({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: number }) {
  return (
    <Card className="p-4 md:p-5">
      <Icon className="size-5 text-ember" aria-hidden />
      <p className="mt-3 text-2xl font-medium tabular-nums md:text-3xl">{value}</p>
      <p className="text-xs text-muted-foreground md:text-sm">{label}</p>
    </Card>
  );
}
