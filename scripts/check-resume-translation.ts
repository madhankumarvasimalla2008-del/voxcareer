// Run: npm run check:resume-translation. Resume language switcher: pure rules + POST /api/resume/translate with
// a stubbed fetch playing Gemini and OpenRouter. No network, no real keys, fictional data only.
import assert from "node:assert/strict";
import path from "node:path";
import { createJiti } from "jiti";
import { applyTranslations, keepTerms, LIMITS, mergeCache, missingTexts, needsTranslation, nextBatch, resumeTexts, verifyTranslation } from "../src/features/resume-i18n/translate";
import type { Profile } from "../src/lib/types";

// Exact-file aliases (see check-profile-route.ts for why).
const src = (f: string) => path.resolve("src", f);
const jiti = createJiti(import.meta.url, {
  alias: {
    "@/lib/server/elevenlabs": src("lib/server/elevenlabs.ts"),
    "@/lib/server/auth": path.resolve("scripts/test/auth-stub.ts"), // signed-in test user, no database needed
    "@/lib/server/translate-resume": src("lib/server/translate-resume.ts"),
    "@/": src("") + path.sep,
  },
});
const authStub = await jiti.import<typeof import("./test/auth-stub")>(path.resolve("scripts/test/auth-stub.ts"));
const { POST } = await jiti.import<typeof import("../src/app/api/resume/translate/route")>("../src/app/api/resume/translate/route.ts");
const { RETRY } = await jiti.import<typeof import("../src/lib/server/extract-profile")>(src("lib/server/extract-profile.ts"));

Object.assign(process.env, { GEMINI_API_KEY: "fake-gemini-key-for-tests" });
delete process.env.LLM_PROVIDER;
delete process.env.OPENROUTER_API_KEY;
delete process.env.OPENROUTER_MODEL;
Object.assign(RETRY, { baseDelayMs: 5, maxDelayMs: 20, minAttemptMs: 0 });

const results: string[] = [];
async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push(name);
  } catch (e) {
    process.stderr.write(`FAIL ${name}: ${e instanceof Error ? e.message : String(e)}\n`);
    process.exitCode = 1;
  }
}

// ---------- Fictional Telugu resume
const ev = { source_quote: "నేను", evidence_status: "explicitly_stated" as const, confidence: 0.9 };
const PROFILE: Profile = {
  source: "live",
  personal: { name: "Divyaa", headline: "సపోర్ట్ ఇంజనీర్", summary: "Divyaa కి 3 సంవత్సరాల సపోర్ట్ అనుభవం ఉంది.", email: "divyaa.demo@example.com", phone: "+91 90000 00000", location: "విజయవాడ", confirmed: true, evidence: { name: ev } },
  education: [{ id: "e1", school: "డెమో కళాశాల", degree: "బి.టెక్", period: "2016 – 2020", detail: "", confirmed: true }],
  experience: [{ id: "x1", role: "సపోర్ట్ ఇంజనీర్", company: "ఫేక్‌కార్ప్", period: "2020 – 2023", bullets: ["రోజుకు 40 టికెట్లు పరిష్కరించాను.", "React డాష్‌బోర్డులు నిర్వహించాను."], confirmed: true, evidence: ev }],
  projects: [],
  skills: [{ id: "s1", name: "React", level: 3, kind: "technical", confirmed: true }, { id: "s2", name: "కస్టమర్ సపోర్ట్", level: 0, kind: "soft", confirmed: false }],
  achievements: [],
  certifications: [{ id: "c1", name: "AWS Cloud Practitioner", issuer: "", year: "2022", confirmed: true }],
  interests: [{ id: "i1", title: "క్లౌడ్", confirmed: true }],
};
const EN: Record<string, string> = {
  "సపోర్ట్ ఇంజనీర్": "Support Engineer", "Divyaa కి 3 సంవత్సరాల సపోర్ట్ అనుభవం ఉంది.": "Divyaa has 3 years of support experience.",
  "విజయవాడ": "Vijayawada", "డెమో కళాశాల": "Demo College", "బి.టెక్": "B.Tech", "ఫేక్‌కార్ప్": "Fakecorp",
  "రోజుకు 40 టికెట్లు పరిష్కరించాను.": "Resolved 40 tickets a day.", "React డాష్‌బోర్డులు నిర్వహించాను.": "Maintained React dashboards.", "కస్టమర్ సపోర్ట్": "Customer support",
};

// ---------- Pure rules
await test("only resume text is collected: never email or phone, never interests", () => {
  const texts = resumeTexts(PROFILE);
  assert.ok(texts.includes("రోజుకు 40 టికెట్లు పరిష్కరించాను."));
  assert.ok(!texts.includes("Divyaa"), "the candidate's name is never sent for translation");
  assert.ok(!texts.includes(PROFILE.personal.email) && !texts.includes(PROFILE.personal.phone), "contact details never leave the device");
  assert.ok(!texts.includes("క్లౌడ్"), "interests aren't on the resume");
});

await test("language detection: only text that needs it is sent", () => {
  assert.equal(needsTranslation("en", "సపోర్ట్ ఇంజనీర్", "te"), true);
  assert.equal(needsTranslation("en", "React", "te"), false, "already English");
  assert.equal(needsTranslation("en", "2016 – 2020", "te"), false, "no letters");
  assert.equal(needsTranslation("en", "Ingeniera de soporte", "es"), true, "Latin-script source language");
  assert.equal(needsTranslation("te", "సపోర్ట్ ఇంజనీర్", "te"), false, "already Telugu");
  assert.equal(needsTranslation("te", "React డాష్‌బోర్డులు", "te"), false, "Telugu with a tech term");
  assert.equal(needsTranslation("te", "Support engineer", "en"), true);
  assert.equal(needsTranslation("hi", "सपोर्ट इंजीनियर", "hi"), false);
  assert.equal(needsTranslation("hi", "సపోర్ట్ ఇంజనీర్", "te"), true);
  assert.deepEqual(missingTexts(PROFILE, "en", {}, "te").sort(), Object.keys(EN).sort(), "every Telugu field, nothing else");
});

await test("accuracy constraints: facts kept, nothing added or inflated", () => {
  assert.equal(verifyTranslation("రోజుకు 40 టికెట్లు పరిష్కరించాను.", "Resolved 40 tickets a day."), true);
  assert.equal(verifyTranslation("రోజుకు 40 టికెట్లు పరిష్కరించాను.", "Resolved 400 tickets a day."), false, "changed number");
  assert.equal(verifyTranslation("3 సంవత్సరాల అనుభవం", "5 years of experience"), false, "inflated years");
  assert.equal(verifyTranslation("సపోర్ట్ ఇంజనీర్", "Support engineer, top 1% performer"), false, "added a number");
  assert.equal(verifyTranslation("రోజుకు 40 టికెట్లు", "Resolved tickets daily"), false, "dropped a number");
  assert.equal(verifyTranslation("౩ సంవత్సరాలు", "3 years"), true, "Telugu digits = ASCII digits");
  assert.equal(verifyTranslation("२०२२ में", "In 2022"), true, "Devanagari digits");
  assert.equal(verifyTranslation("సపోర్ట్ ఇంజనీర్", "  "), false, "empty");
  assert.equal(verifyTranslation("సపోర్ట్", "Support " + "and much more ".repeat(20)), false, "padded/embellished");
});

await test("candidate name kept exactly: never translated, checked inside other text", () => {
  for (const target of ["en", "te", "hi"] as const) {
    assert.equal(applyTranslations(PROFILE, {}).personal.name, "Divyaa");
    assert.ok(!missingTexts(PROFILE, target, {}, "te").includes("Divyaa"), target);
  }
  const summary = PROFILE.personal.summary;
  assert.deepEqual(keepTerms("Divyaa", [summary]), ["Divyaa"], "sent as a keep-term only when the batch mentions it");
  assert.deepEqual(keepTerms("Divyaa", ["సపోర్ట్ ఇంజనీర్"]), []);
  assert.equal(verifyTranslation(summary, "Divyaa has 3 years of support experience.", ["Divyaa"]), true);
  assert.equal(verifyTranslation(summary, "Divya has 3 years of support experience.", ["Divyaa"]), false, "respelled name rejected");
  assert.equal(verifyTranslation(summary, "దివ్యా కి 3 సంవత్సరాల అనుభవం.", ["Divyaa"]), false, "transliterated name rejected");
});

await test("original data preserved: translation is a separate copy", () => {
  const before = structuredClone(PROFILE);
  const cache = { ...EN, "కస్టమర్ సపోర్ట్": null };
  const out = applyTranslations(PROFILE, cache);
  assert.deepEqual(PROFILE, before, "original profile untouched");
  assert.equal(out.personal.name, "Divyaa", "exact name in the translated resume");
  assert.equal(out.experience[0].bullets[0], "Resolved 40 tickets a day.");
  assert.equal(out.skills[1].name, "కస్టమర్ సపోర్ట్", "failed verification → original text, not a guess");
  assert.equal(out.personal.email, PROFILE.personal.email);
  // Structure and confirmed-information rules carry over unchanged.
  assert.deepEqual(out.skills.map((s) => [s.id, s.confirmed, s.level]), PROFILE.skills.map((s) => [s.id, s.confirmed, s.level]));
  assert.deepEqual(out.experience[0].evidence, PROFILE.experience[0].evidence);
  assert.equal(out.personal.confirmed, PROFILE.personal.confirmed);
});

await test("cache: reused, bounded to current text", () => {
  assert.deepEqual(missingTexts(PROFILE, "en", { ...EN, "కస్టమర్ సపోర్ట్": null }, "te"), [], "cached (incl. kept-original) = no new request");
  const merged = mergeCache({ "old text": "Old", "సపోర్ట్ ఇంజనీర్": "Support Engineer" }, { "విజయవాడ": "Vijayawada" }, resumeTexts(PROFILE));
  assert.deepEqual(merged, { "సపోర్ట్ ఇంజనీర్": "Support Engineer", "విజయవాడ": "Vijayawada" }, "text no longer in the resume is dropped");
});

await test("batching respects request limits", () => {
  const long = "అ".repeat(LIMITS.itemChars + 1);
  const many = Array.from({ length: LIMITS.items + 20 }, (_, i) => `పాఠం ${i}`);
  const { send, tooLong } = nextBatch([long, ...many]);
  assert.equal(send.length, LIMITS.items);
  assert.deepEqual(tooLong, [long]);
});

// ---------- Route with stubbed providers
type Reply = () => Response;
let geminiReplies: Reply[] = [];
let orReplies: Reply[] = [];
const calls = { gemini: 0, or: 0, bodies: [] as string[] };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** Gemini answer that translates each requested item with `fn`. */
let lastItems: { id: string; text: string }[] = [];
const geminiTranslates = (fn: (t: string) => string | undefined = (t) => EN[t]) => () =>
  json(200, { candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify({ items: lastItems.flatMap((i) => (fn(i.text) === undefined ? [] : [{ id: i.id, text: fn(i.text) }])) }) }] }, finishReason: "STOP" }] });
const overloaded = () => json(503, { error: { code: 503, status: "UNAVAILABLE", message: "overloaded" } });

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const body = String(init?.body ?? "");
  calls.bodies.push(body);
  const m = /<resume_items>\n([\s\S]*)\n<\/resume_items>/.exec(body.includes("contents") ? JSON.parse(body).contents?.[0]?.parts?.[0]?.text ?? "" : JSON.parse(body).messages?.[1]?.content ?? "");
  if (m) lastItems = JSON.parse(m[1]);
  if (url.startsWith("https://generativelanguage.googleapis.com/")) { calls.gemini++; const r = geminiReplies.shift(); assert.ok(r, "extra Gemini call"); return r(); }
  if (url === "https://openrouter.ai/api/v1/chat/completions") {
    calls.or++;
    const r = orReplies.shift();
    assert.ok(r, "extra OpenRouter call");
    return r();
  }
  throw new Error("unexpected fetch");
}) as typeof fetch;

const logs: string[] = [];
for (const level of ["log", "warn", "error"] as const) console[level] = (...a: unknown[]) => void logs.push(a.map(String).join(" "));

const items = (texts: string[]) => texts.map((text, i) => ({ id: `t${i}`, text }));
async function post(body: unknown, headers: Record<string, string> = { origin: "http://localhost:3000", "sec-fetch-site": "same-origin" }) {
  const res = await POST(new Request("http://localhost:3000/api/resume/translate", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));
  return { status: res.status, data: await res.json() };
}
function scenario(gemini: Reply[], or: Reply[] = []) {
  geminiReplies = [...gemini];
  orReplies = [...or];
  calls.gemini = calls.or = 0;
  calls.bodies = [];
}

await test("translates through Gemini and returns verified items", async () => {
  const texts = missingTexts(PROFILE, "en", {}, "te");
  scenario([geminiTranslates()]);
  const { status, data } = await post({ language: "en", items: items(texts) });
  assert.equal(status, 200);
  assert.equal(calls.gemini, 1);
  texts.forEach((t, i) => assert.equal(data.translations[`t${i}`], EN[t]));
  assert.deepEqual(data.unverified, []);
  const sent = calls.bodies.join("\n");
  assert.ok(sent.includes("<resume_items>") && sent.includes("into English"), "translation prompt, not the transcript prompt");
  assert.ok(!sent.includes(PROFILE.personal.email) && !sent.includes(PROFILE.personal.phone));
});

await test("route: name keep-term enforced", async () => {
  const summary = PROFILE.personal.summary;
  scenario([geminiTranslates((t) => (t === summary ? "Divya has 3 years of support experience." : EN[t]))]);
  const bad = await post({ language: "en", items: items([summary, "సపోర్ట్ ఇంజనీర్"]), keep: ["Divyaa"] });
  assert.equal(bad.status, 200);
  assert.deepEqual(bad.data.unverified, ["t0"], "respelled name → kept original");
  assert.equal(bad.data.translations.t1, "Support Engineer");
  assert.ok(calls.bodies.join("").includes('Copy these exactly as written') && calls.bodies.join("").includes('\\"Divyaa\\"'), "prompt names the exact term");
  scenario([geminiTranslates()]);
  const good = await post({ language: "en", items: items([summary]), keep: ["Divyaa"] });
  assert.equal(good.data.translations.t0, "Divyaa has 3 years of support experience.");
  scenario([]);
  assert.equal((await post({ language: "en", items: items(["x"]), keep: Array(6).fill("a") })).status, 400, "keep is bounded");
});

await test("inflated or missing items are flagged, not used", async () => {
  const texts = ["రోజుకు 40 టికెట్లు పరిష్కరించాను.", "సపోర్ట్ ఇంజనీర్", "విజయవాడ"];
  scenario([geminiTranslates((t) => (t.includes("40") ? "Resolved 400 tickets a day." : t === "విజయవాడ" ? undefined : EN[t]))]);
  const { status, data } = await post({ language: "en", items: items(texts) });
  assert.equal(status, 200);
  assert.deepEqual(data.translations, { t1: "Support Engineer" });
  assert.deepEqual(data.unverified.sort(), ["t0", "t2"]);
});

await test("nothing verifiable or wrong format: clear 502, retryable", async () => {
  scenario([geminiTranslates(() => "")]);
  const none = await post({ language: "en", items: items(["సపోర్ట్ ఇంజనీర్"]) });
  assert.equal(none.status, 502);
  assert.match(none.data.error, /couldn't be verified.*original resume is unchanged/);
  scenario([() => json(200, { candidates: [{ content: { role: "model", parts: [{ text: '{"wrong":1}' }] }, finishReason: "STOP" }] })]);
  assert.equal((await post({ language: "en", items: items(["సపోర్ట్ ఇంజనీర్"]) })).status, 502);
});

await test("Gemini down: translation-specific 503 (no fallback configured)", async () => {
  scenario(Array.from({ length: RETRY.attempts }, () => overloaded));
  const { status, data } = await post({ language: "hi", items: items(["సపోర్ట్ ఇంజనీర్"]) });
  assert.equal(status, 503);
  assert.match(data.error, /Translation isn't available right now\. Your original resume is unchanged/);
  assert.ok(!/interview/i.test(data.error), "not the profile-extraction wording");
});

await test("Gemini 503 → OpenRouter fallback translates", async () => {
  Object.assign(process.env, { OPENROUTER_API_KEY: "fake-openrouter-key", OPENROUTER_MODEL: "example-provider/example-model" });
  try {
    scenario(Array.from({ length: RETRY.attempts }, () => overloaded), [() => json(200, { choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ items: [{ id: "t0", text: "Support Engineer" }] }) } }] })]);
    const { status, data } = await post({ language: "en", items: items(["సపోర్ట్ ఇంజనీర్"]) });
    assert.equal(status, 200);
    assert.equal(calls.or, 1);
    assert.deepEqual(data.translations, { t0: "Support Engineer" });
  } finally {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_MODEL;
  }
});

await test("request validation and same-origin", async () => {
  scenario([]);
  for (const bad of [{ language: "fr", items: items(["x"]) }, { language: "en", items: [] }, { language: "en", items: items(["x"]), extra: 1 },
    { language: "en", items: [{ id: "../x", text: "x" }] }, { language: "en", items: items(Array.from({ length: LIMITS.items + 1 }, () => "x")) },
    { language: "en", items: [{ id: "t0", text: "a" }, { id: "t0", text: "b" }] }]) {
    assert.equal((await post(bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal((await post({ language: "en", items: items(["x"]) }, { origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal(calls.gemini, 0);
});

await test("signed out: 401, no translation call", async () => {
  scenario([]);
  authStub.session.signedIn = false;
  try {
    assert.equal((await post({ language: "en", items: items(["విజయవాడ"]) })).status, 401);
    assert.equal(calls.gemini, 0);
  } finally { authStub.session.signedIn = true; }
});

await test("guest demo: signed out but in the guest demo, translation is allowed past auth", async () => {
  scenario([]);
  authStub.session.signedIn = false;
  authStub.session.guest = true;
  try {
    assert.notEqual((await post({ language: "en", items: items(["విజయవాడ"]) })).status, 401);
  } finally { authStub.session.signedIn = true; authStub.session.guest = false; }
});

await test("logs carry no resume content or keys", () => {
  const all = logs.join("\n");
  for (const s of ["fake-gemini-key-for-tests", "fake-openrouter-key", "సపోర్ట్", "Support Engineer", "Divyaa", "సంవత్సరాల"]) assert.ok(!all.includes(s), "log leak");
});

process.stdout.write(`check-resume-translation: ${results.length} passed\n${results.map((r) => `  ok  ${r}`).join("\n")}\n`);
