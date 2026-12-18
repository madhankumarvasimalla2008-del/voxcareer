// Structured job search: validated input → ranked, explained results → validated output.
// Used by POST /api/jobs/search, which the /find-work buttons and Vox's search_jobs tool both call,
// so the agent only ever repeats what this returns. Relative imports: also run by jiti in scripts/.
import { z } from "zod";
import type { Profile } from "../../lib/types";
import { formatSalary, matchJob, monthlyMax, PERIOD_LABEL, rankJobs } from "./matching";
import { CATEGORIES, EMPLOYMENT_TYPES, type JobApplication, type JobCategory, type JobListing } from "./types";

/* ---------- input ---------- */

const blank = (v: unknown) => (v === "" || v === null ? undefined : v);
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());

export const SearchInput = z.object({
  // What the candidate said or tapped (the agent fills these):
  category: text(60),
  location: text(60),
  employment_type: z.preprocess(
    (v) => (typeof v === "string" ? blank(v.trim().toLowerCase().replace(/[\s-]+/g, "_")) : blank(v)),
    z.enum(["full_time", "part_time", "contract"]).optional(),
  ),
  min_monthly_salary: z.preprocess(blank, z.coerce.number().int().min(0).max(1_000_000).optional()),
  availability: text(80),
  // From the saved profile (filled by the browser, never by the agent):
  skills: z.array(z.object({ name: z.string().trim().min(1).max(80), confirmed: z.boolean() })).max(100).default([]),
  /** Periods of CONFIRMED roles ("2019 — 2022"), for the experience check. */
  experience: z.array(z.string().max(60)).max(30).default([]),
  /** Jobs the candidate reported as suspicious. */
  exclude_ids: z.array(z.string().max(80)).max(200).default([]),
  limit: z.number().int().min(1).max(5).default(3),
});
export type SearchInput = z.input<typeof SearchInput>;

/* ---------- output ---------- */

export const JobResult = z.object({
  id: z.string(),
  title: z.string(),
  employer: z.string(),
  location: z.string(),
  category: z.string(),
  employment_type: z.string(),
  salary: z.string(),
  monthly_max: z.number(),
  demo: z.boolean(),
  verified_employer: z.boolean(),
  experience_required: z.number(),
  required_skills: z.array(z.string()),
  you_have: z.array(z.string()),
  to_confirm: z.array(z.string()),
  not_recorded: z.array(z.string()),
  pays_enough: z.boolean().nullable(),
  reasons: z.array(z.string()),
  /** Plain-English summary the agent can read out word for word. */
  summary: z.string(),
});
export type JobResult = z.infer<typeof JobResult>;

export const SearchOutput = z.object({
  criteria: z.object({
    category: z.string().nullable(),
    location: z.string().nullable(),
    employment_type: z.string().nullable(),
    min_monthly_salary: z.number().nullable(),
    availability: z.string().nullable(),
  }),
  notes: z.array(z.string()),
  results: z.array(JobResult),
  total_matching: z.number(),
  all_demo: z.boolean(),
  notice: z.string(),
});
export type SearchOutput = z.infer<typeof SearchOutput>;

export const JobDetails = z.object({
  id: z.string(),
  title: z.string(),
  employer: z.string(),
  description: z.string(),
  responsibilities: z.array(z.string()),
  working_hours: z.string().nullable(),
  application_requirements: z.array(z.string()),
  demo: z.boolean(),
  verified_employer: z.boolean(),
  how_to_apply: z.string(),
});
export type JobDetails = z.infer<typeof JobDetails>;

export type Criteria = { category?: string; location?: string; employment_type?: string; min_monthly_salary?: number; availability?: string };

/* ---------- trust rules ---------- */

/** A demo/fictional listing can never show as verified, whatever its data says. */
export const isVerified = (j: JobListing) => j.verified_employer && !j.demo_listing;
export const isExpired = (j: JobListing, now: Date) => !!j.expires_at && Date.parse(j.expires_at) <= now.getTime();

/** draft = no consent yet; demo = consented but only stored here; delivered = a real backend confirmed receipt. */
export function deliveryState(a: Pick<JobApplication, "status" | "consent_at" | "demo" | "delivered_at">): "draft" | "demo" | "delivered" {
  if (a.status === "draft" || !a.consent_at) return "draft";
  return a.demo || !a.delivered_at ? "demo" : "delivered";
}

/* ---------- search ---------- */

const GENERIC = new Set(["work", "worker", "workers", "job", "jobs", "level", "entry", "helper"]);
const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 2 && !GENERIC.has(w));

// ponytail: 4-letter stem match ("electrical" → Electrician); replace with a synonym list per language when needed.
export function resolveCategory(said: string): JobCategory | null {
  const w = words(said);
  return CATEGORIES.find((c) => words(c).some((cw) => w.some((x) => x === cw || (x.length >= 4 && cw.length >= 4 && x.slice(0, 4) === cw.slice(0, 4))))) ?? null;
}

const ANYWHERE = /^(any|anywhere|any ?place|no preference|everywhere)$/i;
const typeLabel = (t: string) => EMPLOYMENT_TYPES.find((e) => e.id === t)?.label ?? t;
const uniq = (xs: string[]) => [...new Set(xs)];
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function searchJobs(listings: JobListing[], raw: SearchInput, now = new Date()): SearchOutput {
  const q = SearchInput.parse(raw);
  // matchJob reads only skills and confirmed experience periods from the profile.
  const profile = {
    skills: q.skills.map((s, i) => ({ id: `s${i}`, ...s })),
    experience: q.experience.map((period) => ({ confirmed: true, period })),
  } as unknown as Profile;
  const notes: string[] = [];

  const category = q.category ? resolveCategory(q.category) : null;
  if (q.availability) notes.push("Start dates are not recorded for these listings, so when you can start was not used to filter them.");
  if (q.category && !category) notes.push(`We have no "${q.category}" jobs. We have: ${CATEGORIES.join(", ")}.`);
  const location = q.location && !ANYWHERE.test(q.location) ? q.location : null;
  const prefs = { location: location ?? "", employment_type: q.employment_type ?? ("" as const) };

  let pool = listings.filter((j) => !isExpired(j, now) && !q.exclude_ids.includes(j.id));
  if (category) pool = pool.filter((j) => j.category === category);
  if (location) {
    const here = pool.filter((j) => matchJob(j, profile, prefs).locationOk);
    if (!here.length && pool.length) notes.push(`No ${category ?? ""} jobs in ${location} right now. There are some in: ${uniq(pool.map((j) => j.location)).join(", ")}.`.replace("  ", " "));
    pool = here;
  }

  const ranked = rankJobs(pool, profile, prefs)
    .map(({ job, match }) => ({ job, match, paysEnough: q.min_monthly_salary ? monthlyMax(job) >= q.min_monthly_salary : null }))
    .sort((a, b) => Number(b.paysEnough !== false) - Number(a.paysEnough !== false)); // stable: keeps skill ranking

  const results = ranked.slice(0, q.limit).map(({ job, match, paysEnough }): JobResult => {
    const salary = `${formatSalary(job)} per ${PERIOD_LABEL[job.salary_period]}`;
    const reasons = [...match.reasons];
    if (paysEnough !== null) reasons.push(paysEnough
      ? `Can pay up to about ${inr(monthlyMax(job))} a month. You asked for ${inr(q.min_monthly_salary!)}.`
      : `Pays up to about ${inr(monthlyMax(job))} a month, less than the ${inr(q.min_monthly_salary!)} you asked for.`);
    const n = job.required_skills.length;
    return {
      id: job.id, title: job.title, employer: job.employer, location: job.location, category: job.category,
      employment_type: typeLabel(job.employment_type), salary, monthly_max: monthlyMax(job),
      demo: job.demo_listing, verified_employer: isVerified(job), experience_required: job.experience_required,
      required_skills: job.required_skills, you_have: match.confirmed, to_confirm: match.unconfirmed, not_recorded: match.missing,
      pays_enough: paysEnough, reasons,
      summary: [jobSummary(job), n ? `You have ${match.confirmed.length} of the ${n} skills it needs, confirmed.` : ""].filter(Boolean).join(" "),
    };
  });

  const out: SearchOutput = {
    criteria: {
      category, location, employment_type: q.employment_type ? typeLabel(q.employment_type) : null,
      min_monthly_salary: q.min_monthly_salary ?? null, availability: q.availability ?? null,
    },
    notes, results, total_matching: ranked.length,
    all_demo: results.every((r) => r.demo),
    notice: results.some((r) => r.demo)
      ? "These are DEMO examples, not real vacancies. Applying saves on this device only; nothing is sent to an employer."
      : "",
  };
  return SearchOutput.parse(out);
}

/** Facts about the listing only (no candidate data): safe for any caller, including the agent's webhook. */
export function jobSummary(job: JobListing): string {
  return [
    `${job.title} at ${job.employer}, in ${job.location}.`,
    `Pay: ${formatSalary(job).replace(" – ", " to ")} per ${PERIOD_LABEL[job.salary_period]}.`,
    `${typeLabel(job.employment_type)}.`,
    job.experience_required ? `Needs ${job.experience_required} year${job.experience_required > 1 ? "s" : ""} of experience.` : "No experience needed.",
    job.required_skills.length ? `Skills needed: ${job.required_skills.join(", ")}.` : "",
    job.demo_listing ? "This is a demo example, not a real vacancy." : "",
    isVerified(job) ? "The employer is verified." : "The employer is not verified.",
  ].filter(Boolean).join(" ");
}

/** A listing that exists in the source and hasn't expired. Anything else must not be described as available. */
export function currentJob(jobs: JobListing[], id: string, now = new Date()): { job: JobListing } | { error: "missing" | "expired" } {
  const job = jobs.find((j) => j.id === id);
  if (!job) return { error: "missing" };
  return isExpired(job, now) ? { error: "expired" } : { job };
}

/* ---------- ElevenLabs webhook tools (server-to-server; no candidate data, ever) ---------- */

/** Only the spoken criteria. Unknown keys (candidate ids, skills, limits…) are rejected, not ignored. */
export const ToolSearchInput = SearchInput.pick({
  category: true, location: true, employment_type: true, min_monthly_salary: true, availability: true,
}).strict();
export const ToolDetailsInput = z.object({ job_id: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/i) }).strict();

export const ToolJob = JobResult.pick({
  id: true, title: true, employer: true, location: true, category: true, employment_type: true, salary: true,
  monthly_max: true, demo: true, verified_employer: true, experience_required: true, required_skills: true, pays_enough: true,
}).extend({ summary: z.string() }).strict();
export const ToolSearchOutput = SearchOutput.omit({ results: true }).extend({ results: z.array(ToolJob).max(5) }).strict();
export type ToolSearchOutput = z.infer<typeof ToolSearchOutput>;

/** Job search for the agent: same ranking, but nothing about the candidate (the server doesn't know who is calling). */
export function searchJobsForTool(listings: JobListing[], input: z.infer<typeof ToolSearchInput>, now = new Date()): ToolSearchOutput {
  const out = searchJobs(listings, { ...input, limit: 3 }, now);
  const byId = new Map(listings.map((j) => [j.id, j]));
  return ToolSearchOutput.parse({
    ...out,
    results: out.results.map((r) => ({
      id: r.id, title: r.title, employer: r.employer, location: r.location, category: r.category, employment_type: r.employment_type,
      salary: r.salary, monthly_max: r.monthly_max, demo: r.demo, verified_employer: r.verified_employer,
      experience_required: r.experience_required, required_skills: r.required_skills, pays_enough: r.pays_enough,
      summary: jobSummary(byId.get(r.id)!),
    })),
  });
}

export function jobDetails(job: JobListing): JobDetails {
  return JobDetails.parse({
    id: job.id, title: job.title, employer: job.employer, description: job.description,
    responsibilities: job.responsibilities ?? [], working_hours: job.working_hours ?? null,
    application_requirements: job.application_requirements ?? [],
    demo: job.demo_listing, verified_employer: isVerified(job),
    how_to_apply: job.demo_listing
      ? "Apply on the VOXCAREER screen. This is a demo: the application is saved on this device and not sent to any employer."
      : "Apply on the VOXCAREER screen.",
  });
}
