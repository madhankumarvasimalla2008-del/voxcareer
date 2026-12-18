import type { Profile } from "@/lib/types";
import { matchJob } from "./matching";
import type { JobListing, JobPrefs } from "./types";

export type SkillNeed = { skill: string; jobs: number; demoOnly: boolean };
export type Roadmap = {
  /** Jobs that overlap the candidate's skills or interests and fit their preferences. */
  relevantJobs: number;
  demoOnly: boolean;
  /** Asked for by relevant jobs and already confirmed. */
  confirmed: SkillNeed[];
  /** Asked for by relevant jobs; candidate mentioned it but hasn't confirmed it. */
  unconfirmed: SkillNeed[];
  /** Asked for by relevant jobs; not yet recorded in the profile (NOT "lacking"). */
  notRecorded: SkillNeed[];
  /** Relevant jobs where every required skill is confirmed. */
  readyJobs: number;
};

const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);

/** A job is relevant if it shares a skill (confirmed or not) or one of the candidate's interests names it. */
export function buildRoadmap(jobs: JobListing[], profile: Profile | null, prefs?: JobPrefs): Roadmap {
  const interests = (profile?.interests ?? []).flatMap((i) => words(i.title));
  const relevant = jobs
    .map((job) => ({ job, m: matchJob(job, profile, prefs) }))
    .filter(({ job, m }) =>
      m.locationOk !== false && m.typeOk !== false &&
      (m.confirmed.length + m.unconfirmed.length > 0 || words(`${job.title} ${job.category}`).some((w) => interests.includes(w))));

  const tally = (pick: (m: ReturnType<typeof matchJob>) => string[]) => {
    const by = new Map<string, SkillNeed>();
    for (const { job, m } of relevant)
      for (const skill of pick(m)) {
        const k = skill.toLowerCase();
        const cur = by.get(k) ?? { skill, jobs: 0, demoOnly: true };
        by.set(k, { ...cur, jobs: cur.jobs + 1, demoOnly: cur.demoOnly && job.demo_listing });
      }
    // Skills wanted by more jobs first: the most useful to work on.
    return [...by.values()].sort((a, b) => b.jobs - a.jobs || a.skill.localeCompare(b.skill));
  };

  return {
    relevantJobs: relevant.length,
    demoOnly: relevant.every(({ job }) => job.demo_listing),
    confirmed: tally((m) => m.confirmed),
    unconfirmed: tally((m) => m.unconfirmed),
    notRecorded: tally((m) => m.missing),
    readyJobs: relevant.filter(({ job, m }) => job.required_skills.length > 0 && m.confirmed.length === job.required_skills.length).length,
  };
}

// ponytail: keyword → generic practice idea. No courses, providers or certificates are named on purpose;
// swap for a reviewed learning-resource list when one exists.
const ACTIVITIES: [RegExp, string][] = [
  [/driv|riding|route/, "Practise with an experienced, licensed driver beside you. Learn the main roads in your area."],
  [/wir|electric|fault/, "Watch an experienced electrician at work and help with simple jobs while they guide you. Always switch the power off first."],
  [/pipe|leak|plumb/, "Help an experienced plumber on small repairs and watch how they find leaks."],
  [/paint|surface/, "Practise on a small wall or old board. Ask a painter to show you how to prepare the surface."],
  [/stitch|sew|measure|tailor/, "Practise simple stitches on spare cloth every day. Ask a tailor to check your work."],
  [/typing|data entry|excel|computer|smartphone/, "Practise a little every day on a computer or phone. Ask a friend or family member to show you the basics."],
  [/safety/, "Ask an experienced worker to explain the safety rules of the job and why each one matters."],
  [/harvest|physical/, "Build strength and stamina slowly. Ask experienced workers how they work safely for long hours."],
  [/html|react|typescript|troubleshoot/, "Build something small, step by step, and ask someone who does this work to look at it."],
  [/communicat|visitor|alert/, "Practise by talking to people at work or at home. Ask someone you trust for honest feedback."],
];
export const activityFor = (skill: string) =>
  ACTIVITIES.find(([re]) => re.test(skill.toLowerCase()))?.[1] ??
  "Ask someone who does this work to show you, then practise a little every day.";
