// Run: npm run check:trust. Offline unit tests for Phase 2 QA & trust invariants.
import assert from "node:assert/strict";
import { buildDeterministicWorkerProfile, confirmWorkerProfile, emptyWorkerDraft } from "../src/features/worker-onboarding/model";
import { clearSession, DEFAULT, fromRow, toRow } from "../src/lib/cloud";
import { DEMO_PROFILE } from "../src/lib/demo-data";
import {
  formatLanguageName,
  formatTravelPref,
  profileCompleteness,
  SKILL_EVIDENCE_LABELS,
  SKILL_EVIDENCE_LEVELS,
  skillEvidenceFor,
  VERIFICATION_STATUS_LABELS,
  VERIFICATION_STATUSES,
  verificationStatusFor,
} from "../src/lib/trust";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

test("all 5 skill evidence levels and 3 verification statuses have plain labels", () => {
  assert.deepEqual(SKILL_EVIDENCE_LEVELS, [
    "self_reported",
    "portfolio_supported",
    "employer_endorsed",
    "formally_certified",
    "independently_assessed",
  ]);
  for (const level of SKILL_EVIDENCE_LEVELS) {
    assert.ok(SKILL_EVIDENCE_LABELS[level].trim().length > 0);
  }
  assert.deepEqual(VERIFICATION_STATUSES, ["not_verified", "pending", "verified"]);
  for (const status of VERIFICATION_STATUSES) {
    assert.ok(VERIFICATION_STATUS_LABELS[status].trim().length > 0);
  }
});

test("100% completeness and confirmation NEVER marks a demo or self-reported profile verified", () => {
  const draft = {
    ...emptyWorkerDraft("en"),
    name: "Test Worker",
    occupation: "mechanic" as const,
    skills: ["Brake repair"],
    experienceYears: "3-5" as const,
    previousWork: "Demo garage",
    location: "Hyderabad",
    languagesSpoken: ["en", "te"],
    completedAt: "2026-12-20T00:00:00.000Z",
  };
  const confirmed = confirmWorkerProfile(buildDeterministicWorkerProfile(draft, "demo"));
  assert.equal(profileCompleteness(confirmed), 100);
  assert.equal(verificationStatusFor(confirmed), "not_verified");
  assert.equal(skillEvidenceFor("Brake repair", confirmed), "self_reported");

  assert.equal(verificationStatusFor(DEMO_PROFILE), "not_verified");
  assert.equal(profileCompleteness(null), 0);
});

test("formatLanguageName converts codes like 'en' to 'English' in profile summaries", () => {
  assert.equal(formatLanguageName("en"), "English");
  assert.equal(formatLanguageName("te"), "Telugu");
  assert.equal(formatLanguageName("hi"), "Hindi");
  assert.equal(formatTravelPref("nearby"), "Nearby (under 5 km)");

  const p = buildDeterministicWorkerProfile({ ...emptyWorkerDraft("en"), occupation: "plumber", languagesSpoken: ["en", "hi"] }, "demo");
  assert.ok(p.personal.summary.includes("Languages: English, Hindi."));
  assert.ok(!/\bLanguages: en\b/.test(p.personal.summary));
});

test("persistence: confirmed profile, editable location, and unfinished onboarding resume cleanly", () => {
  const draft = { ...emptyWorkerDraft("te"), step: 5, occupation: "tailor" as const, location: "Vijayawada" };
  const unfinishedRow = toRow({ ...DEFAULT, workerOnboarding: draft });
  const resumed = fromRow(unfinishedRow);
  assert.equal(resumed.workerOnboarding?.step, 5);
  assert.equal(resumed.workerOnboarding?.completedAt, undefined);
  assert.equal(resumed.workerOnboarding?.location, "Vijayawada");

  const profile = confirmWorkerProfile(buildDeterministicWorkerProfile(draft, "live"));
  profile.personal.location = "Guntur"; // manual edit
  const savedRow = toRow({ ...DEFAULT, profile, workerOnboarding: { ...draft, completedAt: "2026-12-20T01:00:00.000Z" } });
  const reloaded = fromRow(savedRow);
  assert.equal(reloaded.profile?.personal.location, "Guntur");
  assert.equal(reloaded.workerOnboarding?.completedAt, "2026-12-20T01:00:00.000Z");

  // clearSession preserves profile (guest/account isolation boundary handled in store.tsx)
  const cleared = { ...reloaded, ...clearSession() };
  assert.equal(cleared.profile?.personal.location, "Guntur");
});

console.log(`check-trust: ${passed} passed`);
