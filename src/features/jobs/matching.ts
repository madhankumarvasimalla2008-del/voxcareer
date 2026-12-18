import type { Profile } from "@/lib/types";
import type { JobListing, JobPrefs, SalaryPeriod } from "./types";

export type Match = {
  /** Required skills backed by a skill the candidate CONFIRMED. The only verified matches. */
  confirmed: string[];
  /** Required skills the candidate mentioned but hasn't confirmed yet. Not counted as matches. */
  unconfirmed: string[];
  /** Required skills not found in the profile. */
  missing: string[];
  /** Years from confirmed work history dates; null when no dates could be read. */
  years: number | null;
  experienceOk: boolean | null;
  locationOk: boolean | null;
  typeOk: boolean | null;
  reasons: string[];
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
// ponytail: substring match ("wiring" ~ "house wiring"); swap for a skills taxonomy when real data arrives.
const same = (a: string, b: string) => {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

/** Sum of years across confirmed roles, read from their dates ("2019 — 2022", "2022 — Present"). */
export function confirmedYears(profile: Profile | null, now = new Date().getFullYear()): number | null {
  let total = 0, found = false;
  for (const e of profile?.experience ?? []) {
    if (!e.confirmed) continue;
    const ys = (e.period.match(/\b(19|20)\d{2}\b/g) ?? []).map(Number);
    if (!ys.length) continue;
    const end = ys.length > 1 ? ys[ys.length - 1] : /present|now|current/i.test(e.period) ? now : ys[0];
    total += Math.max(0, end - ys[0]);
    found = true;
  }
  return found ? total : null;
}

export function matchJob(job: JobListing, profile: Profile | null, prefs?: JobPrefs): Match {
  const skills = profile?.skills ?? [];
  const confirmed: string[] = [], unconfirmed: string[] = [], missing: string[] = [];
  for (const req of job.required_skills) {
    const hits = skills.filter((s) => same(s.name, req));
    if (hits.some((s) => s.confirmed)) confirmed.push(req);
    else if (hits.length) unconfirmed.push(req);
    else missing.push(req);
  }

  const years = confirmedYears(profile);
  const experienceOk = job.experience_required === 0 ? true : years === null ? null : years >= job.experience_required;
  const loc = prefs?.location.trim();
  const locationOk = loc ? job.location.toLowerCase() === "remote" || same(job.location, loc) : null;
  const typeOk = prefs?.employment_type ? job.employment_type === prefs.employment_type : null;

  const reasons: string[] = [];
  const n = job.required_skills.length;
  if (n) reasons.push(`${confirmed.length} of ${n} skills match your confirmed skills.`);
  if (unconfirmed.length) reasons.push(`Confirm ${list(unconfirmed)} on your profile to count ${unconfirmed.length > 1 ? "them" : "it"}.`);
  if (missing.length) reasons.push(`Not in your profile yet: ${list(missing)}.`);
  if (job.experience_required === 0) reasons.push("No experience needed.");
  else if (years === null) reasons.push(`Needs ${job.experience_required} year${job.experience_required > 1 ? "s" : ""} of experience. Confirm your work history dates so we can check.`);
  else reasons.push(`Needs ${job.experience_required} year${job.experience_required > 1 ? "s" : ""}. Your confirmed work history shows about ${years}.`);
  if (locationOk !== null) reasons.push(locationOk ? `In or near your preferred place (${loc}).` : `Not in your preferred place (${loc}).`);
  if (typeOk !== null) reasons.push(typeOk ? "Matches the type of work you want." : "Different type of work than you asked for.");

  return { confirmed, unconfirmed, missing, years, experienceOk, locationOk, typeOk, reasons };
}

const list = (xs: string[]) => xs.join(", ");

/** Rank: confirmed skill matches first, then fit on experience/location/type. No invented scores. */
export function rankJobs(jobs: JobListing[], profile: Profile | null, prefs?: JobPrefs) {
  const rank = (m: Match) =>
    m.confirmed.length * 10 + m.unconfirmed.length * 2 + [m.experienceOk, m.locationOk, m.typeOk].filter(Boolean).length;
  return jobs
    .map((job) => ({ job, match: matchJob(job, profile, prefs) }))
    .sort((a, b) => rank(b.match) - rank(a.match));
}

// ponytail: fixed 26 work days / 208 hours a month, good enough for a filter; not for payroll.
const PER_MONTH: Record<SalaryPeriod, number> = { hour: 208, day: 26, month: 1 };
export const monthlyMax = (j: JobListing) => j.salary_max * PER_MONTH[j.salary_period];

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const PERIOD_LABEL: Record<SalaryPeriod, string> = { hour: "hour", day: "day", month: "month" };
export const formatSalary = (j: Pick<JobListing, "salary_min" | "salary_max" | "salary_period">) =>
  `${inr.format(j.salary_min)} – ${inr.format(j.salary_max)}`;
