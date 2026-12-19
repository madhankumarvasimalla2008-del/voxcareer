"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Bookmark, BookmarkCheck, CheckCircle2, Circle, CircleDot, MapPin, Mic, Target, TrendingUp } from "lucide-react";
import { Card, Eyebrow } from "@/components/brand";
import { NoProfile, PageSkeleton } from "@/components/states";
import { ThemeSelect } from "@/components/theme";
import { buttonVariants } from "@/components/ui/button";
import { DemoBadge, MatchSummary, SkillRow, useJobs, useSavedJobs } from "@/features/jobs/components";
import { formatSalary, PERIOD_LABEL, rankJobs } from "@/features/jobs/matching";
import { activityFor, buildRoadmap } from "@/features/jobs/roadmap";
import { GOALS } from "@/lib/demo-data";
import { allItems, completion, useCareer } from "@/lib/store";

export default function Dashboard() {
  const { profile, prefs, hydrated, jobPrefs } = useCareer();
  const { jobs } = useJobs();
  const { isSaved, toggle } = useSavedJobs();
  if (!hydrated) return <PageSkeleton />;
  if (!profile) return <NoProfile what="dashboard" />;

  const pct = completion(profile);
  const unconfirmed = allItems(profile).filter((i) => !i.confirmed).length;
  const goal = GOALS.find((g) => g.id === prefs.goal)?.title ?? "Grow in my field";
  const firstName = profile.personal.name.split(" ")[0];
  const skills = [...profile.skills].sort((a, b) => b.level - a.level);
  const hasConfirmedSkills = profile.skills.some((s) => s.confirmed);
  // Shared engine: only jobs with at least one CONFIRMED skill match are recommended.
  const matched = rankJobs(jobs, profile, jobPrefs).filter((r) => r.match.confirmed.length > 0);
  const recs = matched.slice(0, 4);
  const roadmap = buildRoadmap(jobs, profile, jobPrefs);
  const learn = roadmap.notRecorded.slice(0, 3);
  const first = roadmap.unconfirmed.length ? 2 : 1; // number of the first "not yet recorded" step
  const gaps = Object.entries(
    matched.flatMap((r) => r.match.missing).reduce<Record<string, number>>((n, k) => ({ ...n, [k]: (n[k] ?? 0) + 1 }), {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <Eyebrow>Career dashboard</Eyebrow>
          <h1 className="mt-3 text-3xl font-medium md:text-4xl">
            Good to see you, <span className="font-heading italic font-normal text-ember">{firstName}.</span>
          </h1>
          <p className="mt-2 flex items-center gap-2 text-muted-foreground"><Target className="size-4" /> Goal: {goal}</p>
        </div>
        <div className="flex flex-col items-start gap-3 md:items-end">
          <ThemeSelect />
          <Link href="/interview" className={buttonVariants({ variant: "outline", size: "xl" })}>Practice a mock interview <ArrowRight /></Link>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.2fr]">
        {/* Completion */}
        <Card className="flex items-center gap-6">
          <Ring value={pct} />
          <div>
            <h2 className="font-medium">Profile completeness</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {unconfirmed ? `${unconfirmed} item${unconfirmed > 1 ? "s" : ""} waiting for your review.` : "All details reviewed by you. Verification status: Not verified."}
            </p>
            {unconfirmed > 0 && <Link href="/profile" className="mt-3 inline-flex items-center gap-1 text-sm text-ember hover:underline">Review now <ArrowRight className="size-3.5" /></Link>}
          </div>
        </Card>

        {/* Skills overview */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Skills overview</h2>
            <span className="text-xs text-muted-foreground">{skills.length} skills</span>
          </div>
          <ul className="mt-4 space-y-2.5">
            {skills.slice(0, 5).map((s, i) => (
              <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm">
                <span>{s.name}</span>
                <span className="text-xs tabular-nums text-muted-foreground">{s.level}/5</span>
                <div className="col-span-2 h-1 overflow-hidden rounded-full bg-secondary">
                  <motion.div className="h-full rounded-full bg-foreground/80" initial={{ width: 0 }} animate={{ width: `${s.level * 20}%` }} transition={{ delay: i * 0.06, duration: 0.6 }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        {/* Missing skills */}
        <Card className="md:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Skills not yet recorded</h2>
            <TrendingUp className="size-4 text-ember" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Skills asked for by the demo jobs that match your confirmed skills.</p>
          {gaps.length ? (
            <ul className="mt-4 divide-y divide-border">
              {gaps.map(([name, n]) => (
                <li key={name} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{name}</span>
                  <span className="text-xs text-muted-foreground">{n} job{n > 1 ? "s" : ""}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              {hasConfirmedSkills ? "No gaps found in your matched jobs." : "Confirm your skills to see which ones jobs are asking for."}
            </p>
          )}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* Jobs */}
        <section aria-labelledby="h-jobs">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="h-jobs" className="text-lg font-medium">Recommended jobs</h2>
            <Link href="/jobs" className="text-xs text-muted-foreground hover:text-foreground">Matched on confirmed skills only · See all</Link>
          </div>
          {!hasConfirmedSkills ? (
            <div className="grain flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-12 text-center">
              <div className="mb-4 grid size-12 place-items-center rounded-full border border-border bg-card text-ember"><Mic className="size-5" /></div>
              <h3 className="font-medium">No confirmed skills yet</h3>
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">Finish your voice interview with Vox, then confirm your skills. We only match jobs to skills you have confirmed.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link href="/interview" className={buttonVariants({ variant: "ember", size: "xl" })}><Mic /> Talk to Vox</Link>
                <Link href="/profile" className={buttonVariants({ variant: "outline", size: "xl" })}>Confirm my skills</Link>
              </div>
            </div>
          ) : !recs.length ? (
            <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
              None of the demo jobs ask for your confirmed skills yet. <Link href="/jobs" className="font-medium text-foreground hover:underline">Browse all jobs</Link>
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {recs.map(({ job: j, match }, i) => {
                const saved = isSaved(j.id);
                return (
                  <motion.article key={j.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                    className="group flex flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-foreground/20">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-medium"><Link href={`/jobs/${j.id}`} className="hover:underline">{j.title}</Link></h3>
                        <p className="text-sm text-muted-foreground">{j.employer}</p>
                      </div>
                      {j.demo_listing && <DemoBadge />}
                    </div>
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="size-3.5" />{j.location} · {formatSalary(j)} / {PERIOD_LABEL[j.salary_period]}
                    </p>
                    <div className="mt-3"><MatchSummary match={match} total={j.required_skills.length} /></div>
                    <div className="mt-3 space-y-2.5">
                      <SkillRow items={match.confirmed} tone="bg-success/15 text-success-ink" label="Matches" />
                      <SkillRow items={match.unconfirmed} tone="bg-warning/15 text-warning" label="Unconfirmed" />
                      <SkillRow items={match.missing} tone="bg-secondary text-muted-foreground" label="Not yet recorded" />
                    </div>
                    <div className="mt-auto flex items-center gap-2 border-t border-border pt-4">
                      <Link href={`/jobs/${j.id}`} className="inline-flex items-center gap-1 text-sm font-medium hover:text-ember">
                        View &amp; apply <ArrowUpRight className="size-3.5" />
                      </Link>
                      <button aria-label={saved ? "Unsave job" : "Save job"} aria-pressed={saved} onClick={() => toggle(j.id)}
                        className="ml-auto rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
                        {saved ? <BookmarkCheck className="size-4 text-ember" /> : <Bookmark className="size-4" />}
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>

        {/* Roadmap: built from the skills that relevant jobs ask for (shared matching engine). */}
        <section aria-labelledby="h-roadmap">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="h-roadmap" className="text-lg font-medium">Your career roadmap</h2>
            {roadmap.relevantJobs > 0 && roadmap.demoOnly && <DemoBadge>Based on demo jobs</DemoBadge>}
          </div>
          <Card>
            {roadmap.relevantJobs === 0 ? (
              <div className="py-6 text-center">
                <h3 className="font-medium">We need to know you a little better</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">
                  Tell Vox about your work and the jobs you want. Then we can show you what to work on next.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Link href="/interview" className={buttonVariants({ variant: "ember", size: "xl" })}><Mic /> Talk to Vox</Link>
                  <Link href="/jobs" className={buttonVariants({ variant: "outline", size: "xl" })}>Look at jobs</Link>
                </div>
              </div>
            ) : (
              <ol className="relative space-y-6">
                <span className="absolute bottom-2 left-[9px] top-2 w-px bg-border" aria-hidden />
                {roadmap.unconfirmed.length > 0 && (
                  <Step state="active" label="Step 1" title="Check what Vox heard">
                    <p>You told Vox about these. Jobs ask for them, but they only count after you confirm them:</p>
                    <SkillRow items={roadmap.unconfirmed.map((n) => n.skill)} tone="bg-warning/15 text-warning" label="Said, not confirmed yet" />
                    <Link href="/profile" className="inline-flex min-h-10 items-center gap-1 font-medium text-ember-ink hover:underline">Confirm on my profile <ArrowRight className="size-3.5" /></Link>
                  </Step>
                )}

                {learn.map((n, i) => (
                  <Step key={n.skill} state={i === 0 && !roadmap.unconfirmed.length ? "active" : "next"} label={`Step ${i + first}`} title={n.skill}>
                    <p>
                      <span className="font-medium text-foreground">Not yet recorded</span> in your profile.
                      Asked for by {n.jobs} {n.demoOnly ? "demo " : ""}job{n.jobs > 1 ? "s" : ""}.
                    </p>
                    <p><span className="font-medium text-foreground">Try this:</span> {activityFor(n.skill)}</p>
                    <Link href="/interview?focus=skill" className="inline-flex min-h-10 items-center gap-1 font-medium text-ember-ink hover:underline">
                      I already know this. Tell Vox <ArrowRight className="size-3.5" />
                    </Link>
                  </Step>
                ))}

                <Step state={roadmap.readyJobs ? "active" : "next"} label={`Step ${learn.length + first}`} title="Apply to jobs that fit you">
                  {roadmap.confirmed.length > 0 && (
                    <SkillRow items={roadmap.confirmed.map((n) => n.skill)} tone="bg-success/15 text-success-ink" label="Confirmed skills jobs want" />
                  )}
                  <p>
                    {roadmap.readyJobs
                      ? `You have every skill for ${roadmap.readyJobs} ${roadmap.demoOnly ? "demo " : ""}job${roadmap.readyJobs > 1 ? "s" : ""}.`
                      : "Keep going. Each skill you confirm opens more jobs."}
                  </p>
                  <Link href="/jobs" className="inline-flex min-h-10 items-center gap-1 font-medium text-ember-ink hover:underline">See jobs <ArrowRight className="size-3.5" /></Link>
                </Step>
              </ol>
            )}
            {learn.length > 0 && (
              <p className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">
                “Tell Vox” starts a short talk with Vox. Your saved profile stays, and nothing changes until you say yes to each change.
              </p>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}

function Step({ state, label, title, children }: {
  state: "done" | "active" | "next"; label: string; title: string; children: React.ReactNode;
}) {
  return (
    <li className="relative flex gap-4">
      <span className="relative z-10 bg-card">
        {state === "done" ? <CheckCircle2 className="size-5 text-success" /> : state === "active" ? <CircleDot className="size-5 text-ember" /> : <Circle className="size-5 text-muted-foreground" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <h3 className="font-medium">{title}</h3>
        <div className="mt-1.5 space-y-2.5 text-sm text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

function Ring({ value }: { value: number }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <div className="relative size-24 shrink-0" role="img" aria-label={`${value}% complete`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--secondary)" strokeWidth="6" />
        <motion.circle cx="40" cy="40" r={r} fill="none" stroke="var(--ember)" strokeWidth="6" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ duration: 1, ease: "easeOut" }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xl font-medium tabular-nums">{value}%</span>
    </div>
  );
}
