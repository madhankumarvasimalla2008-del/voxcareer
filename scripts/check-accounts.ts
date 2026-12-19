// Run: npm run check:accounts. Offline: the pure rules behind accounts and cloud persistence (src/lib/cloud.ts).
// Fictional data only.
import assert from "node:assert/strict";
import { clearSession, DEFAULT, fromRow, hasData, isPublicPath, readLegacy, safeNext, sameData, summarize, toRow, type State } from "../src/lib/cloud";
import { errorResponse } from "../src/lib/server/elevenlabs";

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => void | Promise<void>) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); } catch (e) { failures.push(`${name}: ${e instanceof Error ? e.message : e}`); }
}

const ev = { source_quote: "I fix bikes", evidence_status: "explicitly_stated" as const, confidence: 0.9 };
const STATE: State = {
  ...DEFAULT,
  prefs: { name: "Test Candidate", language: "te", goal: "grow", onboarded: true },
  profile: {
    source: "live",
    personal: { name: "Test Candidate", headline: "Mechanic", summary: "Fixes bikes.", email: "", phone: "", location: "Demo Town", confirmed: true, evidence: { name: ev } },
    education: [], projects: [], achievements: [], certifications: [], interests: [],
    experience: [{ id: "x1", role: "Mechanic", company: "Demo Garage", period: "2020 – 2023", bullets: ["Fixed 10 bikes a day."], confirmed: true, evidence: ev }],
    skills: [{ id: "s1", name: "Repairs", level: 3, confirmed: true }, { id: "s2", name: "Welding", level: 0, confirmed: false }],
  },
  transcript: [{ id: "l1", speaker: "user", text: "I fix bikes", at: 0 }],
  pendingTranscript: [{ id: "l2", speaker: "user", text: "and scooters", at: 1 }],
  savedJobs: ["job-1"],
  resumeLang: "en",
  resumeTranslations: { en: { "ఒక": "One", "రెండు": null } },
};

await test("row round trip: everything survives, translations separate from the profile", () => {
  const row = toRow(STATE);
  assert.deepEqual(Object.keys(row).sort(), ["prefs", "profile", "resume_lang", "resume_translations", "template", "transcript", "workspace"]);
  assert.ok(!("resumeTranslations" in (row.profile ?? {})), "translations never inside the profile");
  assert.deepEqual(fromRow(JSON.parse(JSON.stringify(row))), STATE);
});

await test("older or partial rows load with defaults", () => {
  assert.deepEqual(fromRow(null), DEFAULT);
  const old = fromRow({ prefs: { name: "X" } as State["prefs"], profile: { ...STATE.profile!, interests: undefined } as unknown as State["profile"] });
  assert.equal(old.prefs.language, "en", "missing prefs filled");
  assert.deepEqual(old.profile!.interests, [], "missing sections filled");
  assert.deepEqual(old.jobPrefs, DEFAULT.jobPrefs);
});

await test("legacy browser copy: offered only when it holds something", () => {
  assert.equal(readLegacy(null), null);
  assert.equal(readLegacy("{not json"), null, "corrupt copy ignored, not thrown");
  assert.equal(readLegacy(JSON.stringify(DEFAULT)), null, "empty copy not offered");
  const legacy = readLegacy(JSON.stringify(STATE));
  assert.deepEqual(legacy?.resumeTranslations, STATE.resumeTranslations, "translations preserved");
  assert.deepEqual(legacy?.transcript, STATE.transcript, "transcript preserved");
  assert.ok(hasData({ ...DEFAULT, prefs: { ...DEFAULT.prefs, onboarded: true } }));
  assert.ok(!hasData(DEFAULT));
});

await test("summaries tell the two copies apart", () => {
  assert.equal(summarize(DEFAULT), "nothing yet");
  const s = summarize(STATE);
  assert.match(s, /profile for Test Candidate with 3 items/);
  assert.match(s, /interview transcript \(1 lines\)/);
  assert.match(s, /1 resume translation/);
});

await test("jsonb key order doesn't break verification", () => {
  assert.ok(sameData({ a: 1, b: { c: [1, { d: 2, e: 3 }] } }, { b: { c: [1, { e: 3, d: 2 }] }, a: 1 }));
  assert.ok(!sameData({ a: 1 }, { a: 2 }));
  assert.ok(!sameData([1, 2], [2, 1]), "array order still matters");
});

await test("post-login redirect: same-site paths only", () => {
  assert.equal(safeNext("/resume"), "/resume");
  assert.equal(safeNext("/jobs/123?tab=a"), "/jobs/123?tab=a");
  for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/x\u0000y", "/login", "/register?next=/x"]) {
    assert.equal(safeNext(bad), "/dashboard", String(bad));
  }
});

await test("public vs protected pages", () => {
  for (const p of ["/", "/login", "/register"]) assert.ok(isPublicPath(p), p);
  for (const p of ["/dashboard", "/profile", "/resume", "/interview", "/settings", "/onboarding", "/employer", "/loginx", "/jobs/1", "/login/x"]) assert.ok(!isPublicPath(p), p);
});

await test("clear session removes only the live session", () => {
  const cleared = { ...STATE, ...clearSession() };
  assert.deepEqual(cleared.transcript, []);
  assert.equal(cleared.pendingTranscript, null);
  assert.deepEqual(cleared.profile, STATE.profile, "clearing the session keeps the profile");
  assert.deepEqual(cleared.resumeTranslations, STATE.resumeTranslations);
  assert.deepEqual(cleared.savedJobs, STATE.savedJobs);
});

await test("errorResponse: missing schema (42P01) returns 503 without leaking details", async () => {
  const res = errorResponse(Object.assign(new Error('relation "demo_users" does not exist'), { code: "42P01" }), "test");
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.match(body.error, /schema not migrated/i);
  assert.ok(!body.error.includes("demo_users"));
});

await test("errorResponse: unexpected error returns 500 without leaking message", async () => {
  const res = errorResponse(Object.assign(new Error("secret-connection-string"), { code: "ECONNREFUSED" }), "test");
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.equal(body.error, "Something went wrong on our side. Please try again.");
  assert.ok(!JSON.stringify(body).includes("secret-connection-string"));
});

console.log(`check-accounts: ${passed} passed`);
if (failures.length) {
  for (const f of failures) console.error(`FAIL ${f}`);
  process.exit(1);
}
