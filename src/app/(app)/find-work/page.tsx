"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ConversationProvider, useConversationClientTool } from "@elevenlabs/react";
import { AlertCircle, Flag, Loader2, Mic, PhoneOff } from "lucide-react";
import { toast } from "sonner";
import { Eyebrow } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { Waveform } from "@/components/waveform";
import { Button, buttonVariants } from "@/components/ui/button";
import { ApplyDialog, DemoBadge, ReadAloud, SkillRow, StatusPill, useApplications, useJobs, VerifiedBadge } from "@/features/jobs/components";
import { deliveryState, ToolSearchOutput, type Criteria, type JobResult, type SearchOutput } from "@/features/jobs/search";
import { CATEGORIES, EMPLOYMENT_TYPES, type JobListing, type JobPrefs } from "@/features/jobs/types";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { JobKnown } from "@/lib/voice/session-context";
import type { SessionStatus, TranscriptLine, VoiceEvent, VoiceSession } from "@/lib/voice/types";
import { useLiveVoice } from "@/lib/voice/use-live-voice";
import { endVoiceSession, startVoiceSession } from "@/lib/voice/voice-service";

const INSTRUCTIONS =
  "Tap the big orange button and tell Vox what work you want and where. Vox will look for jobs and read them to you. " +
  "If you cannot talk now, open Choose with buttons. The jobs here are demo examples, not real vacancies.";
const PAY = [undefined, 10000, 15000, 20000, 25000];
const WHEN = ["Now", "Within a month", "Later"];
const REPORT_REASONS = ["Asks me to pay money", "Looks fake", "Wrong information", "Something else"];

export default function FindWork() {
  return (
    <ConversationProvider>
      <FindWorkInner />
    </ConversationProvider>
  );
}

async function postSearch<T>(body: object): Promise<T> {
  const res = await fetch("/api/jobs/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Job search failed. Please try again.");
  return data as T;
}

const needsOf = (r: JobResult) => [
  r.required_skills.length ? `Skills: ${r.required_skills.join(", ")}` : "No special skills listed",
  r.experience_required ? `${r.experience_required}+ year${r.experience_required > 1 ? "s" : ""} of experience` : "No experience needed",
  `Pay: ${r.salary}`,
];

function FindWorkInner() {
  const { hydrated, profile, prefs, jobPrefs, findWorkPrefs, jobReports, update } = useCareer();
  const { jobs, findJob } = useJobs();
  const { forJob } = useApplications();
  const startLive = useLiveVoice();
  const session = useRef<VoiceSession | null>(null);

  const [status, setStatus] = useState<SessionStatus>("idle");
  const [speaking, setSpeaking] = useState(false);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<Criteria | null>(null); // null = use what's saved
  const [out, setOut] = useState<SearchOutput | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [apply, setApply] = useState<{ job: JobListing; needs: string[] } | null>(null);
  const [buttonsOpen, setButtonsOpen] = useState(false);

  const confirmedSkills = (profile?.skills ?? []).filter((s) => s.confirmed).map((s) => s.name);
  const saved: Criteria = {
    category: findWorkPrefs.category,
    location: jobPrefs.location || (profile?.personal.confirmed ? profile.personal.location : "") || undefined,
    employment_type: jobPrefs.employment_type || undefined,
    min_monthly_salary: findWorkPrefs.min_monthly_salary,
    availability: findWorkPrefs.availability,
  };
  const current = criteria ?? saved;

  const runSearch = useCallback(async (c: Criteria) => {
    const data = await postSearch<SearchOutput>({
      ...c,
      skills: (profile?.skills ?? []).filter((s) => s.name.trim()).slice(0, 100).map((s) => ({ name: s.name.slice(0, 80), confirmed: s.confirmed })),
      experience: (profile?.experience ?? []).filter((e) => e.confirmed && e.period).slice(0, 30).map((e) => e.period.slice(0, 60)),
      exclude_ids: jobReports.map((r) => r.job_id).slice(0, 200),
    });
    setOut(data);
    setSearchError(null);
    return data;
  }, [profile, jobReports]);

  const search = (c: Criteria) => {
    setSearching(true);
    runSearch(c).catch((e) => setSearchError(e.message)).finally(() => setSearching(false));
  };

  // First results from what's already saved, so the page is useful before anyone speaks.
  const didInit = useRef(false);
  useEffect(() => {
    if (!hydrated || didInit.current) return;
    didInit.current = true;
    runSearch(saved).catch((e) => setSearchError(e.message));
  });

  const openApply = (id: string) => {
    const job = findJob(id);
    const r = out?.results.find((x) => x.id === id);
    if (!job) return false;
    setApply({ job, needs: r ? needsOf(r) : [] });
    return true;
  };

  /* ---------- Vox's tools (see agent/ELEVENLABS-SETUP.md) ----------
     search_jobs and get_job_details are webhook tools: ElevenLabs calls the server directly.
     open_application is the only client tool: it opens the consent screen and can never apply. */

  useConversationClientTool("open_application", ({ job_id }: Record<string, unknown>) => {
    const id = typeof job_id === "string" ? job_id : "";
    // Only a job that is on screen right now; the agent can't open arbitrary ids.
    if (!out?.results.some((r) => r.id === id) || !openApply(id)) {
      return "That job is not on the screen. Ask the candidate to choose one of the jobs shown.";
    }
    return "The application screen is open. Nothing has been sent or submitted. Ask the candidate to check what will be shared and to tap yes only if they agree. You cannot apply for them. This is a demo: nothing is sent to an employer.";
  });

  /** When Vox's search_jobs webhook returns, show the same search here, personalised with this device's profile. */
  const mirrorToolSearch = (result: string) => {
    let json: unknown;
    try { json = JSON.parse(result); } catch { return; }
    const p = ToolSearchOutput.safeParse(json);
    if (!p.success) return;
    const k = p.data.criteria;
    const c: Criteria = Object.fromEntries(Object.entries({
      category: k.category, location: k.location, employment_type: k.employment_type,
      min_monthly_salary: k.min_monthly_salary, availability: k.availability,
    }).filter(([, v]) => v !== null));
    setCriteria(c);
    search(c);
  };

  const mirrorRef = useRef(mirrorToolSearch);
  useEffect(() => { mirrorRef.current = mirrorToolSearch; });

  /* ---------- voice session ---------- */

  const onEvent = useCallback((e: VoiceEvent) => {
    if (e.type === "status") {
      setStatus(e.status);
      if (e.status === "ended" || e.status === "error") session.current = null;
    } else if (e.type === "mode") setSpeaking(e.mode === "speaking");
    else if (e.type === "transcript") setLines((l) => [...l, e.line].slice(-6));
    else if (e.type === "tool_result" && e.name === "search_jobs") mirrorRef.current(e.result);
    else if (e.type === "error") {
      setVoiceError(e.message);
      setButtonsOpen(true);
    }
  }, []);

  const startTalk = async () => {
    setVoiceError(null);
    setLines([]);
    const known: JobKnown = { ...current, confirmed_skills: confirmedSkills };
    try {
      session.current = await startVoiceSession({ language: prefs.language, userName: prefs.name, context: { mode: "job_search", known }, onEvent }, startLive);
    } catch (err) {
      setStatus("idle");
      setVoiceError(err instanceof Error ? err.message : "Couldn't start Vox.");
      setButtonsOpen(true);
    }
  };
  const stopTalk = async () => {
    await endVoiceSession(session.current).catch(() => {});
    session.current = null;
    setStatus("ended");
  };
  useEffect(() => () => void session.current?.end().catch(() => {}), []);

  /* ---------- buttons path: the candidate's own taps are saved for next time ---------- */

  const choose = (patch: Criteria) => {
    const c = { ...current, ...patch };
    setCriteria(c);
    update((s) => ({
      jobPrefs: {
        ...s.jobPrefs,
        ...("location" in patch && { location: patch.location ?? "" }),
        ...("employment_type" in patch && { employment_type: (patch.employment_type ?? "") as JobPrefs["employment_type"] }),
      },
      findWorkPrefs: {
        ...s.findWorkPrefs,
        ...Object.fromEntries((["category", "min_monthly_salary", "availability"] as const).filter((k) => k in patch).map((k) => [k, patch[k]])),
      },
    }));
    search(c);
  };

  const report = (id: string, reason: string) => {
    update((s) => ({ jobReports: [...s.jobReports, { job_id: id, reason, at: new Date().toISOString(), sent: false }] }));
    setOut((o) => o && { ...o, results: o.results.filter((r) => r.id !== id) });
    toast.success("Thank you. We hid this job.", { description: "Your report is saved on this device only. It is not sent to anyone yet (demo)." });
  };

  if (!hydrated) return <PageSkeleton />;

  const live = status === "connecting" || status === "connected";
  const statusText = status === "connecting" ? "Connecting to Vox…"
    : status === "connected" ? (speaking ? "Vox is talking" : "Vox is listening. Speak now.")
    : "Tap the button to talk to Vox";
  const level = () => (speaking ? session.current?.getOutputLevel() ?? 0 : session.current?.getInputLevel() ?? 0);
  const locations = [...new Set(jobs.map((j) => j.location))];
  const crit = out?.criteria;
  const looking = crit && [crit.category ?? "Any work", crit.location ? `in ${crit.location}` : "anywhere", crit.employment_type,
    crit.min_monthly_salary ? `₹${crit.min_monthly_salary.toLocaleString("en-IN")}+ a month` : null, crit.availability && `available ${crit.availability.toLowerCase()}`]
    .filter(Boolean).join(" · ");

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-3 text-center">
        <Eyebrow className="justify-center">Find work</Eyebrow>
        <h1 className="text-3xl font-medium leading-tight md:text-5xl">Tell Vox what work you want</h1>
        <p className="text-lg text-muted-foreground md:text-xl">Tap the big button and talk. Vox will find jobs and read them to you.</p>
        <ReadAloud text={INSTRUCTIONS} lang="en" label="Listen to how it works" />
      </header>

      <div className="flex flex-col items-center gap-4">
        <button type="button" onClick={live ? stopTalk : startTalk} disabled={status === "connecting"}
          aria-label={live ? "Stop talking to Vox" : "Start talking to Vox"}
          className={cn("grid size-36 place-items-center rounded-full shadow-lg transition-transform focus-visible:ring-4 focus-visible:ring-ring/60 focus-visible:outline-none active:scale-95 disabled:opacity-70 md:size-44",
            live ? "bg-foreground text-background" : "bg-ember text-ember-foreground hover:bg-ember/90")}>
          {status === "connecting" ? <Loader2 className="size-14 animate-spin" aria-hidden /> : live ? <PhoneOff className="size-14" aria-hidden /> : <Mic className="size-16" aria-hidden />}
        </button>
        <p className="text-xl font-medium" aria-live="polite">{statusText}</p>
        <div className="h-20 w-full max-w-xl">
          <Waveform getLevel={status === "connected" ? level : undefined} bars={48} color={speaking ? "--ember" : "--muted-foreground"} />
        </div>
      </div>

      {voiceError && (
        <div role="alert" className="flex gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-base">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <p><strong>Vox can&apos;t talk right now.</strong> {voiceError} You can choose with the buttons below.</p>
        </div>
      )}

      {lines.length > 0 && (
        <section aria-label="Conversation with Vox" aria-live="polite" className="space-y-3 rounded-3xl border border-border bg-card p-5">
          {lines.slice(-4).map((l) => (
            <p key={l.id} className={l.speaker === "agent" ? "text-xl leading-relaxed md:text-2xl" : "text-lg text-muted-foreground"}>
              <span className="font-semibold">{l.speaker === "agent" ? "Vox: " : "You: "}</span>{l.text}
            </p>
          ))}
        </section>
      )}

      <details open={buttonsOpen} onToggle={(e) => setButtonsOpen(e.currentTarget.open)} className="rounded-3xl border border-border bg-card p-5">
        <summary className="flex min-h-12 cursor-pointer items-center text-lg font-medium">Choose with buttons</summary>
        <div className="mt-4 space-y-6">
          <Choices legend="What work?" value={current.category}
            options={[{ label: "Any work", value: undefined }, ...CATEGORIES.map((c) => ({ label: c, value: c as string }))]}
            onPick={(category) => choose({ category })} />
          <Choices legend="Where?" value={current.location}
            options={[{ label: "Anywhere", value: undefined }, ...locations.map((l) => ({ label: l, value: l }))]}
            onPick={(location) => choose({ location })} />
          <Choices legend="What kind of job?" value={current.employment_type}
            options={[{ label: "Any", value: undefined }, ...EMPLOYMENT_TYPES.map((t) => ({ label: t.label, value: t.id as string }))]}
            onPick={(employment_type) => choose({ employment_type })} />
          <Choices legend="Pay you need each month" value={current.min_monthly_salary}
            options={PAY.map((p) => ({ label: p ? `₹${p.toLocaleString("en-IN")} or more` : "Any pay", value: p }))}
            onPick={(min_monthly_salary) => choose({ min_monthly_salary })} />
          <Choices legend="When can you start?" value={current.availability}
            options={[{ label: "Not sure", value: undefined }, ...WHEN.map((w) => ({ label: w, value: w }))]}
            onPick={(availability) => choose({ availability })} />
        </div>
      </details>

      <section aria-labelledby="h-results" aria-busy={searching} className="space-y-4">
        <div className="space-y-1">
          <h2 id="h-results" className="text-2xl font-medium">Jobs for you</h2>
          {looking && <p className="text-lg text-muted-foreground">Looking for: {looking}</p>}
        </div>
        {out?.notice && (
          <p className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-base text-warning"><strong>Demo:</strong> {out.notice.replace(/^These are DEMO examples/, "These are examples")}</p>
        )}
        {out?.notes.map((n) => <p key={n} className="text-base text-muted-foreground">{n}</p>)}
        {searchError && <p role="alert" className="text-base text-destructive">{searchError}</p>}
        {!out && !searchError && <p className="flex items-center gap-2 text-lg text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden /> Looking for jobs…</p>}
        {out && out.results.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-lg">No jobs found for this. Try &ldquo;Anywhere&rdquo; or another kind of work.</p>
        )}
        <ul className="space-y-5">
          {out?.results.map((r) => {
            const app = forJob(r.id);
            return (
              <li key={r.id}>
                <ResultCard r={r} onApply={() => openApply(r.id)} onReport={(reason) => report(r.id, reason)}
                  applied={app && <><StatusPill status={app.status} /> {deliveryState(app) === "demo" && <span className="text-sm text-muted-foreground">Saved on this device only. Not sent to the employer.</span>}</>} />
              </li>
            );
          })}
        </ul>
        <Link href="/jobs" className="inline-flex min-h-11 items-center text-base font-medium text-ember-ink hover:underline">See all jobs →</Link>
      </section>

      {apply && (
        <ApplyDialog key={apply.job.id} job={apply.job} needs={apply.needs} open onOpenChange={(o) => !o && setApply(null)} />
      )}
    </div>
  );
}

function Choices<T extends string | number | undefined>({ legend, options, value, onPick }: {
  legend: string; options: { label: string; value: T }[]; value: T; onPick: (v: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-lg font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Button key={o.label} type="button" size="xl" variant={o.value === value ? "ember" : "outline"} aria-pressed={o.value === value}
            onClick={() => onPick(o.value)} className="text-base">
            {o.label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

function ResultCard({ r, onApply, onReport, applied }: { r: JobResult; onApply: () => void; onReport: (reason: string) => void; applied?: React.ReactNode }) {
  return (
    <article aria-labelledby={`job-${r.id}`} className="space-y-4 rounded-3xl border border-border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        {r.demo && <DemoBadge>Demo · not a real job</DemoBadge>}
        <VerifiedBadge verified={r.verified_employer} />
      </div>
      <div>
        <h3 id={`job-${r.id}`} className="text-2xl font-semibold leading-tight">{r.title}</h3>
        <p className="text-lg text-muted-foreground">{r.employer}</p>
      </div>
      <p className="text-2xl font-semibold tabular-nums">{r.salary}</p>
      <p className="text-lg">
        {r.location} · {r.employment_type} · {r.experience_required ? `${r.experience_required}+ year${r.experience_required > 1 ? "s" : ""} experience` : "No experience needed"}
      </p>
      <div className="space-y-3">
        <SkillRow items={r.you_have} tone="bg-success/15 text-success-ink" label="You have (confirmed)" />
        <SkillRow items={r.to_confirm} tone="bg-warning/15 text-warning" label="You said this, please confirm" />
        <SkillRow items={r.not_recorded} tone="bg-secondary text-muted-foreground" label="Not yet recorded" />
      </div>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-base font-medium">Why Vox picked this job</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-base text-muted-foreground">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
      </details>
      {applied && <div className="flex flex-wrap items-center gap-2">{applied}</div>}
      <div className="flex flex-wrap gap-3">
        <Button variant="ember" size="xl" onClick={onApply} className="text-base">Apply</Button>
        <ReadAloud text={r.summary} lang="en" label="Listen" />
        <Link href={`/jobs/${r.id}`} className={cn(buttonVariants({ variant: "outline", size: "xl" }), "text-base")}>More details</Link>
      </div>
      <details className="text-base">
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-muted-foreground"><Flag className="size-4" aria-hidden /> Report this job</summary>
        <p className="mt-2">What is wrong with this job?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {REPORT_REASONS.map((x) => <Button key={x} variant="outline" size="xl" onClick={() => onReport(x)}>{x}</Button>)}
        </div>
      </details>
    </article>
  );
}
