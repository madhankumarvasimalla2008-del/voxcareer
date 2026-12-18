// npm run check:matching — offline self-check of the job matching engine (no network, fictional data).
import assert from "node:assert/strict";
import { confirmedYears, matchJob, monthlyMax, rankJobs } from "../src/features/jobs/matching";
import { DEMO_JOBS } from "../src/features/jobs/demo-jobs";
import { activityFor, buildRoadmap } from "../src/features/jobs/roadmap";
import type { Profile } from "../src/lib/types";

const profile = {
  personal: { name: "Testa Demoworth", headline: "", email: "", phone: "", location: "Hyderabad", summary: "", confirmed: true },
  education: [], projects: [], achievements: [], certifications: [], interests: [],
  experience: [
    { id: "e1", role: "Electrician", company: "X", period: "2019 — 2022", bullets: [], confirmed: true },
    { id: "e2", role: "Helper", company: "Y", period: "2015 — 2018", bullets: [], confirmed: false }, // unconfirmed: ignored
  ],
  skills: [
    { id: "s1", name: "Wiring", level: 0, confirmed: true },
    { id: "s2", name: "Safety", level: 0, confirmed: false },
  ],
} satisfies Profile;

const job = DEMO_JOBS.find((j) => j.id === "demo-electrician-1")!;
const m = matchJob(job, profile, { location: "hyderabad", employment_type: "contract" });
assert.deepEqual(m.confirmed, ["House wiring"], "only confirmed skills count as matches");
assert.deepEqual(m.unconfirmed, ["Safety"], "unconfirmed skill is reported, not matched");
assert.deepEqual(m.missing, ["Fault finding"]);
assert.equal(m.years, 3, "years only from confirmed roles");
assert.equal(m.experienceOk, true);
assert.equal(m.locationOk, true);
assert.equal(m.typeOk, false);
assert.ok(m.reasons.every((r) => !/%/.test(r)), "no percentages in reasons");

const none = matchJob(job, null);
assert.equal(none.confirmed.length, 0, "no profile: nothing matched, nothing invented");
assert.equal(none.experienceOk, null);
assert.equal(confirmedYears({ ...profile, experience: [{ ...profile.experience[0], period: "2021 — Present" }] }, 2026), 5);

assert.equal(rankJobs(DEMO_JOBS, profile)[0].job.id, "demo-electrician-1", "best confirmed match ranks first");
assert.equal(monthlyMax(DEMO_JOBS.find((j) => j.salary_period === "day")!) % 26, 0);
assert.ok(DEMO_JOBS.every((j) => j.demo_listing && !j.verified_employer), "seed jobs are demo and unverified");

// Roadmap
const rm = buildRoadmap(DEMO_JOBS, profile);
const safety = rm.unconfirmed.find((n) => n.skill === "Safety");
assert.ok(safety && safety.jobs >= 2, "unconfirmed skill tallied across jobs");
assert.ok(!rm.notRecorded.some((n) => n.skill === "Safety"), "mentioned-but-unconfirmed is never 'not recorded'");
assert.ok(rm.confirmed.some((n) => n.skill === "House wiring"));
assert.ok(rm.notRecorded.every((n, i, a) => i === 0 || a[i - 1].jobs >= n.jobs), "most-wanted skills first");
assert.ok(rm.demoOnly && rm.notRecorded.every((n) => n.demoOnly), "demo-derived needs flagged demo");
assert.equal(buildRoadmap(DEMO_JOBS, null).relevantJobs, 0, "no profile: nothing relevant, nothing invented");
const far = buildRoadmap(DEMO_JOBS, profile, { location: "Chennai", employment_type: "" });
assert.ok(far.relevantJobs < rm.relevantJobs, "preferences narrow relevant jobs");
const byInterest = buildRoadmap(DEMO_JOBS, { ...profile, skills: [], interests: [{ id: "i", title: "I want to be a tailor", confirmed: true }] });
assert.equal(byInterest.relevantJobs, 1, "interest alone makes a job relevant");
assert.ok(!/course|certif|academy|udemy|coursera/i.test(DEMO_JOBS.flatMap((j) => j.required_skills).map(activityFor).join(" ")), "no invented courses or certificates");

console.log("check:matching passed");
