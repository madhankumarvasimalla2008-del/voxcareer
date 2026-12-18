// Run: npm run check:profile-route. Drives the real POST /api/profile handler with a stubbed fetch that plays
// ElevenLabs and Gemini (exact wire formats the @google/genai SDK parses). No network, no real keys, fictional data only.
import assert from "node:assert/strict";
import path from "node:path";
import { createJiti } from "jiti";
import { acceptLiveProfile, saveState } from "../src/lib/persist";
import type { Profile } from "../src/lib/types";

// Exact-file aliases for modules imported both as "@/..." and relatively: on Windows a directory alias makes jiti
// load a second copy (forward-slash cache key), which would break `instanceof HttpError`.
const src = (f: string) => path.resolve("src", f);
const jiti = createJiti(import.meta.url, {
  alias: {
    "@/lib/server/elevenlabs": src("lib/server/elevenlabs.ts"),
    "@/lib/server/extract-profile": src("lib/server/extract-profile.ts"),
    "@/features/profile-update/fields": src("features/profile-update/fields.ts"),
    "@/": src("") + path.sep,
  },
});
const { POST } = await jiti.import<typeof import("../src/app/api/profile/route")>("../src/app/api/profile/route.ts");
const { RETRY, GEMINI_MODEL, geminiConfig } = await jiti.import<typeof import("../src/lib/server/extract-profile")>(src("lib/server/extract-profile.ts"));
const { HttpError } = await jiti.import<typeof import("../src/lib/server/elevenlabs")>(src("lib/server/elevenlabs.ts"));

const FAKE_GEMINI_KEY = "fake-gemini-key-for-tests";
Object.assign(process.env, { ELEVENLABS_API_KEY: "fake-el-key", ELEVENLABS_AGENT_ID: "agent_test", GEMINI_API_KEY: FAKE_GEMINI_KEY });
delete process.env.LLM_PROVIDER;
Object.assign(RETRY, { baseDelayMs: 5, maxDelayMs: 20, minAttemptMs: 0 });

// ---------- Fictional transcript + a schema-valid Gemini extraction of it
const SECRET_PHRASE = "Zorblat Quintavius"; // fictional name: must never show up in logs
const turns = [
  { role: "agent", message: "What's your name and what do you do?", time_in_call_secs: 0 },
  { role: "user", message: `I'm ${SECRET_PHRASE}. I fixed bicycles at Wheelwright Demo Co for three years.`, time_in_call_secs: 3 },
];
const item = <T,>(value: T, source_quote: string, evidence_status = "explicitly_stated", confidence = 0.9) => ({ value, source_quote, evidence_status, confidence });
const EXTRACTION = {
  full_name: item(SECRET_PHRASE, `I'm ${SECRET_PHRASE}`),
  professional_headline: item("Bicycle mechanic", "fixed bicycles", "inferred", 0.7),
  summary: null,
  education: [],
  work_experience: [item({ role: "Bicycle mechanic", organization: "Wheelwright Demo Co", period: "three years", highlights: [] }, "I fixed bicycles at Wheelwright Demo Co for three years")],
  projects: [],
  technical_skills: [item("Bicycle repair", "Never said this", "explicitly_stated", 0.9)], // quote not in user's words
  soft_skills: [],
  certifications: [],
  achievements: [],
  career_interests: [],
};

// ---------- Stub fetch
type Reply = () => Response | Promise<Response>;
let elReply: Reply;
let geminiReplies: Reply[];
const calls = { el: 0, gemini: 0, geminiUrls: [] as string[] };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const conversation = (over: object = {}) => () => json(200, { agent_id: "agent_test", status: "done", transcript: turns, ...over });
const geminiOk = (text = JSON.stringify(EXTRACTION)) => () => json(200, { candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] });
const geminiErr = (code: number, status: string, message: string, details?: unknown[]) => () => json(code, { error: { code, status, message, ...(details && { details }) } });
const overloaded = geminiErr(503, "UNAVAILABLE", "The model is overloaded. Please try again later.");

let pendingAbort: ((signal: AbortSignal) => Promise<Response>) | null = null;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith("https://api.elevenlabs.io/")) { calls.el++; return elReply(); }
  if (url.startsWith("https://generativelanguage.googleapis.com/")) {
    calls.gemini++;
    calls.geminiUrls.push(url);
    if (pendingAbort && init?.signal) return pendingAbort(init.signal);
    const next = geminiReplies.shift();
    assert.ok(next, `unexpected extra Gemini call #${calls.gemini}`);
    return next();
  }
  throw new Error("unexpected fetch");
}) as typeof fetch;

// Capture logs to prove nothing sensitive is written.
const logs: string[] = [];
for (const level of ["log", "warn", "error"] as const) console[level] = (...a: unknown[]) => void logs.push(a.map(String).join(" "));

async function post(body: unknown) {
  const res = await POST(new Request("http://localhost:3000/api/profile", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
    body: JSON.stringify(body),
  }));
  return { status: res.status, data: await res.json() };
}

function scenario(el: Reply, gemini: Reply[]) {
  elReply = el;
  geminiReplies = [...gemini];
  calls.el = calls.gemini = 0;
  calls.geminiUrls = [];
}

const results: string[] = [];
async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push(name);
  } catch (e) {
    // console is captured above, so report straight to stderr.
    process.stderr.write(`FAIL ${name}: ${e instanceof Error ? e.message : String(e)}\n`);
    process.exitCode = 1;
  }
}

// ---------- Tests
await test("successful extraction", async () => {
  scenario(conversation(), [geminiOk()]);
  const { status, data } = await post({ conversationId: "conv_ok" });
  assert.equal(status, 200);
  assert.equal(calls.gemini, 1);
  assert.ok(calls.geminiUrls[0].includes(`/models/${GEMINI_MODEL}:generateContent`), "configured model is used");
  const p: Profile = data.profile;
  assert.equal(p.source, "live");
  assert.equal(p.personal.name, SECRET_PHRASE);
  assert.equal(p.personal.evidence?.name?.evidence_status, "explicitly_stated");
  assert.equal(p.personal.evidence?.headline?.evidence_status, "inferred", "evidence_status preserved");
  assert.equal(p.experience[0].company, "Wheelwright Demo Co");
  assert.equal(p.experience[0].evidence?.source_quote, "I fixed bicycles at Wheelwright Demo Co for three years", "source_quote preserved");
  assert.equal(p.experience[0].evidence?.confidence, 0.9, "confidence preserved");
  assert.equal(p.skills[0].evidence?.evidence_status, "unconfirmed", "quote not in user's words is downgraded, never trusted");
  assert.ok(p.skills[0].evidence!.confidence <= 0.3);
  assert.equal(p.certifications.length, 0, "nothing invented");
  assert.ok([p.personal, ...p.experience, ...p.skills].every((i) => !i.confirmed), "everything starts unconfirmed");
});

await test("Gemini 503 followed by successful retry", async () => {
  scenario(conversation(), [overloaded, geminiOk()]);
  const { status, data } = await post({ conversationId: "conv_503" });
  assert.equal(status, 200);
  assert.equal(calls.gemini, 2);
  assert.equal(data.profile.personal.name, SECRET_PHRASE);
});

await test("Gemini 503 on every attempt: bounded retries, sanitized 503", async () => {
  scenario(conversation(), [overloaded, overloaded, overloaded]);
  const { status, data } = await post({ conversationId: "conv_503x3" });
  assert.equal(status, 503);
  assert.equal(calls.gemini, RETRY.attempts);
  assert.match(data.error, /temporarily unavailable/);
});

await test("Gemini 500/502/504 are retried too", async () => {
  for (const code of [500, 502, 504]) {
    scenario(conversation(), [geminiErr(code, "INTERNAL", "boom"), geminiOk()]);
    const { status } = await post({ conversationId: `conv_${code}` });
    assert.equal(status, 200, `${code} then success`);
    assert.equal(calls.gemini, 2);
  }
});

await test("Gemini 429: retried, then success", async () => {
  scenario(conversation(), [geminiErr(429, "RESOURCE_EXHAUSTED", "Resource has been exhausted."), geminiOk()]);
  const { status } = await post({ conversationId: "conv_429" });
  assert.equal(status, 200);
  assert.equal(calls.gemini, 2);
});

await test("Gemini 429 with a retry delay past the time budget: no pointless retry", async () => {
  const quota = geminiErr(429, "RESOURCE_EXHAUSTED", "Quota exceeded.", [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "3600s" }]);
  scenario(conversation(), [quota]);
  const { status, data } = await post({ conversationId: "conv_quota" });
  assert.equal(status, 503);
  assert.equal(calls.gemini, 1);
  assert.match(data.error, /rate limit or quota/);
});

await test("invalid API key: not retried", async () => {
  scenario(conversation(), [geminiErr(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.")]);
  const { status, data } = await post({ conversationId: "conv_badkey" });
  assert.equal(status, 503);
  assert.equal(calls.gemini, 1);
  assert.match(data.error, /rejected the server's GEMINI_API_KEY/);
  assert.ok(!data.error.includes(FAKE_GEMINI_KEY));
});

await test("revoked key (403): not retried", async () => {
  scenario(conversation(), [geminiErr(403, "PERMISSION_DENIED", "Permission denied.")]);
  const { status } = await post({ conversationId: "conv_403" });
  assert.equal(status, 503);
  assert.equal(calls.gemini, 1);
});

await test("invalid model: not retried", async () => {
  scenario(conversation(), [geminiErr(404, "NOT_FOUND", `models/${GEMINI_MODEL} is not found for API version v1beta.`)]);
  const { status, data } = await post({ conversationId: "conv_model" });
  assert.equal(status, 503);
  assert.equal(calls.gemini, 1);
  assert.match(data.error, /model .* isn't available/);
});

await test("other invalid request (400): not retried", async () => {
  scenario(conversation(), [geminiErr(400, "INVALID_ARGUMENT", "Request contains an invalid argument.")]);
  const { status } = await post({ conversationId: "conv_400" });
  assert.equal(status, 502);
  assert.equal(calls.gemini, 1);
});

await test("malformed JSON: not retried", async () => {
  scenario(conversation(), [geminiOk("{ this is not json")]);
  const { status, data } = await post({ conversationId: "conv_badjson" });
  assert.equal(status, 502);
  assert.equal(calls.gemini, 1);
  assert.match(data.error, /invalid profile/);
});

await test("schema-invalid output: not retried, never passed through", async () => {
  scenario(conversation(), [geminiOk(JSON.stringify({ ...EXTRACTION, technical_skills: [{ value: 42 }] }))]);
  const { status, data } = await post({ conversationId: "conv_schema" });
  assert.equal(status, 502);
  assert.equal(calls.gemini, 1);
  assert.equal(data.profile, undefined);
});

await test("Gemini timeout: 504", async () => {
  const saved = { ...RETRY };
  Object.assign(RETRY, { attemptTimeoutMs: 30, attempts: 1 });
  pendingAbort = (signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  scenario(conversation(), []);
  const keepAlive = setInterval(() => {}, 1000); // the SDK unrefs its timeout timer; keep Node running until it fires
  const { status } = await post({ conversationId: "conv_timeout" });
  clearInterval(keepAlive);
  pendingAbort = null;
  Object.assign(RETRY, saved);
  assert.equal(status, 504);
});

await test("missing transcript", async () => {
  scenario(() => json(404, { detail: "not found" }), []);
  assert.equal((await post({ conversationId: "conv_missing" })).status, 404, "unknown conversation");
  scenario(conversation({ agent_id: "someone_elses_agent" }), []);
  assert.equal((await post({ conversationId: "conv_other" })).status, 404, "another agent's conversation");
  scenario(conversation({ transcript: [turns[0]] }), []);
  assert.equal((await post({ conversationId: "conv_nouser" })).status, 422, "no user answers");
  scenario(conversation({ status: "processing" }), []);
  assert.equal((await post({ conversationId: "conv_processing" })).status, 202, "still processing: client polls");
  assert.equal((await post({})).status, 400, "no conversation id");
  assert.equal(calls.gemini, 0, "Gemini never called without a transcript");
});

await test("duplicate requests share one extraction", async () => {
  scenario(conversation(), [overloaded, geminiOk()]);
  const [a, b] = await Promise.all([post({ conversationId: "conv_dup" }), post({ conversationId: "conv_dup" })]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(calls.el, 1, "one ElevenLabs read");
  assert.equal(calls.gemini, 2, "one extraction (with its one retry), not two");
  assert.deepEqual(a.data.profile.experience.map((e: { company: string }) => e.company), b.data.profile.experience.map((e: { company: string }) => e.company));

  // Client side: only the first result for a conversation is applied; a duplicate can't overwrite later edits.
  const state = { pendingConversationId: "conv_dup" as string | null, profile: null as Profile | null };
  Object.assign(state, acceptLiveProfile(state, "conv_dup", a.data.profile, []));
  assert.equal(state.pendingConversationId, null);
  state.profile!.personal.confirmed = true; // user reviews the profile
  assert.deepEqual(acceptLiveProfile(state, "conv_dup", b.data.profile, []), {}, "late duplicate ignored");
  assert.deepEqual(acceptLiveProfile(state, "conv_stale", b.data.profile, []), {}, "stale conversation ignored");
});

await test("profile persistence failure", () => {
  const stored = new Map([["voxcareer:v1", '{"profile":"previous"}']]);
  const full = { setItem: () => { throw new DOMException("quota", "QuotaExceededError"); } };
  assert.equal(saveState(full, "voxcareer:v1", { profile: "new" }), false, "reported, not thrown");
  assert.equal(stored.get("voxcareer:v1"), '{"profile":"previous"}', "previously saved data untouched");
  const ok = { setItem: (k: string, v: string) => void stored.set(k, v) };
  assert.equal(saveState(ok, "voxcareer:v1", { profile: "new" }), true);
  assert.equal(stored.get("voxcareer:v1"), '{"profile":"new"}');
});

await test("config validation: LLM_PROVIDER and GEMINI_API_KEY", () => {
  const key = { GEMINI_API_KEY: "k" };
  assert.doesNotThrow(() => geminiConfig({ ...key }), "unset provider defaults to gemini");
  assert.doesNotThrow(() => geminiConfig({ ...key, LLM_PROVIDER: "gemini" }));
  for (const bad of [" gemini", "gemini\n", '"gemini"', "'gemini'", "Gemini", "openai"]) {
    assert.throws(() => geminiConfig({ ...key, LLM_PROVIDER: bad }), (e: unknown) => e instanceof HttpError && e.status === 503 && /^LLM_PROVIDER (has extra spaces, quotes or capitals\. Set it to exactly: gemini|isn't supported\. Supported: gemini\.)$/.test(e.message) /* fixed text: never echoes the value */, JSON.stringify(bad));
  }
  assert.throws(() => geminiConfig({}), /Set GEMINI_API_KEY/);
  for (const bad of [" k", "k\n", '"k"']) assert.throws(() => geminiConfig({ GEMINI_API_KEY: bad }), /spaces, line breaks or quotes/);
});

await test("config error reaches the client before any Gemini call", async () => {
  process.env.LLM_PROVIDER = '"gemini"';
  scenario(conversation(), []);
  const { status, data } = await post({ conversationId: "conv_cfg" });
  delete process.env.LLM_PROVIDER;
  assert.equal(status, 503);
  assert.equal(calls.gemini, 0);
  assert.match(data.error, /exactly: gemini/);
});

await test("logs carry no key, transcript or candidate data", () => {
  const all = logs.join("\n");
  assert.ok(logs.some((l) => l.includes("[gemini] attempt 1 failed: 503")), "status codes are logged for diagnosis");
  for (const secret of [FAKE_GEMINI_KEY, "fake-el-key", SECRET_PHRASE, "Wheelwright", "bicycles"]) assert.ok(!all.includes(secret), "log leak");
});

process.stdout.write(`check-profile-route: ${results.length} passed\n${results.map((r) => `  ok  ${r}`).join("\n")}\n`);
