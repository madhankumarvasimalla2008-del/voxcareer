// Run: npm run check:worker-onboarding. Offline unit checks for Phase 2 guided worker onboarding.
import assert from "node:assert/strict";
import {
  buildDeterministicWorkerProfile,
  buildWorkerTranscript,
  confirmWorkerProfile,
  emptyWorkerDraft,
  EXPERIENCE_BANDS,
  MAX_PHOTOS,
  TRAVEL_PREFS,
  validatePhotoMeta,
  WORK_TYPES,
  WorkerOnboardingSchema,
} from "../src/features/worker-onboarding/model";
import { ONBOARDING_COPY } from "../src/features/worker-onboarding/translations";
import { DEFAULT, fromRow, toRow } from "../src/lib/cloud";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

test("emptyWorkerDraft passes WorkerOnboardingSchema", () => {
  const d = emptyWorkerDraft("te");
  assert.equal(d.lang, "te");
  assert.equal(d.step, 0);
  assert.equal(WorkerOnboardingSchema.safeParse(d).success, true);
});

test("validatePhotoMeta enforces JPG/PNG/WebP, 5 MB limit, and max count", () => {
  assert.equal(validatePhotoMeta({ type: "image/jpeg", size: 50_000 }, 0), null);
  assert.equal(validatePhotoMeta({ type: "image/png", size: 500_000 }, 2), null);
  assert.ok(validatePhotoMeta({ type: "image/gif", size: 1000 }, 0));
  assert.ok(validatePhotoMeta({ type: "image/jpeg", size: 6 * 1024 * 1024 }, 0));
  assert.ok(validatePhotoMeta({ type: "image/jpeg", size: 1000 }, MAX_PHOTOS));
  assert.ok(validatePhotoMeta({ type: "image/jpeg", size: 0 }, 0));
});

test("buildWorkerTranscript only emits facts provided by the worker", () => {
  const empty = emptyWorkerDraft("en");
  assert.deepEqual(buildWorkerTranscript({ ...empty, languagesSpoken: [] }), []);

  const filled = {
    ...empty,
    occupation: "mechanic" as const,
    experienceYears: "3-5" as const,
    skills: ["Brake repair", "Engine servicing"],
    location: "Hyderabad",
  };
  const lines = buildWorkerTranscript(filled);
  assert.ok(lines.every((l) => l.speaker === "user"));
  assert.ok(lines.some((l) => l.text.includes("Motorcycle / Auto Mechanic")));
  assert.ok(lines.some((l) => l.text.includes("Brake repair")));
  assert.ok(!lines.some((l) => l.text.toLowerCase().includes("certificate")), "never invents certs");
});

test("buildDeterministicWorkerProfile keeps items unconfirmed and distinguishes self-reported credentials", () => {
  const draft = {
    ...emptyWorkerDraft("en"),
    occupation: "electrician" as const,
    skills: ["House wiring"],
    tasks: ["MCB installation"],
    tools: ["Multimeter"],
    previousWork: "Local electrical shop",
    certifications: "ITI Electrician",
    photos: [{
      id: "wp-1",
      name: "panel.jpg",
      type: "image/jpeg" as const,
      size: 20_000,
      dataUrl: "data:image/jpeg;base64,AA==",
      consent: true as const,
      addedAt: "2026-12-20T00:00:00.000Z",
    }],
  };

  const p = buildDeterministicWorkerProfile(draft, "demo");
  assert.equal(p.personal.confirmed, false);
  assert.equal(p.skills.length, 1);
  assert.equal(p.skills[0].confirmed, false);
  assert.ok(p.skills[0].evidence?.source_quote.includes("self-reported"));
  assert.equal(p.certifications[0].confirmed, false);
  assert.match(p.certifications[0].issuer, /not verified/i);
  assert.match(p.projects[0].description, /not proof of qualification/i);

  const confirmed = confirmWorkerProfile(p);
  assert.equal(confirmed.personal.confirmed, true);
  assert.equal(confirmed.skills[0].confirmed, true);
  assert.equal(confirmed.certifications[0].confirmed, true);
});

test("ONBOARDING_COPY covers all 12 steps and choice labels in EN, TE, and HI", () => {
  const stepKeys = ["occupation", "skills", "experience", "tasks", "tools", "previousWork", "photos", "location", "travel", "workTypes", "languages", "certs"] as const;
  for (const lang of ["en", "te", "hi"] as const) {
    const c = ONBOARDING_COPY[lang];
    for (const k of stepKeys) {
      assert.ok(c.steps[k].title.trim().length > 0, `${lang}.steps.${k}.title`);
      assert.ok(c.steps[k].hint.trim().length > 0, `${lang}.steps.${k}.hint`);
    }
    for (const b of EXPERIENCE_BANDS) assert.ok(c.experienceLabels[b].trim().length > 0);
    for (const tr of TRAVEL_PREFS) assert.ok(c.travelLabels[tr].title.trim().length > 0);
    for (const wt of WORK_TYPES) assert.ok(c.workTypeLabels[wt].trim().length > 0);
  }
});

test("cloud.ts round-trip persists workerOnboarding and defaults safely on older rows", () => {
  const draft = { ...emptyWorkerDraft("hi"), step: 4, occupation: "plumber" as const, skills: ["Pipe fitting"] };
  const row = toRow({ ...DEFAULT, workerOnboarding: draft });
  const restored = fromRow(row);
  assert.deepEqual(restored.workerOnboarding, draft);

  const legacy = fromRow({ prefs: DEFAULT.prefs, workspace: {} });
  assert.equal(legacy.workerOnboarding, null);
});

console.log(`check-worker-onboarding: ${passed} passed`);
