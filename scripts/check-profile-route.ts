// Run: npm run check:profile-route. Drives the real POST /api/profile handler with a stubbed fetch that plays
// ElevenLabs, Gemini (exact wire formats the @google/genai SDK parses) and the OpenRouter fallback. No network, no real keys, fictional data only.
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
    "@/lib/server/auth": path.resolve("scripts/test/auth-stub.ts"), // signed-in test user, no database needed
    "@/lib/server/extract-profile": src("lib/server/extract-profile.ts"),
    "@/features/profile-update/fields": src("features/profile-update/fields.ts"),
    "@/": src("") + path.sep,
  },
});
const authStub = await jiti.import<typeof import("./test/auth-stub")>(path.resolve("scripts/test/auth-stub.ts"));
const { POST } = await jiti.import<typeof import("../src/app/api/profile/route")>("../src/app/api/profile/route.ts");
const { RETRY, GEMINI_MODEL, geminiConfig, openRouterConfig, OPENROUTER_URL } = await jiti.import<typeof import("../src/lib/server/extract-profile")>(src("lib/server/extract-profile.ts"));
const { HttpError } = await jiti.import<typeof import("../src/lib/server/elevenlabs")>(src("lib/server/elevenlabs.ts"));

const FAKE_GEMINI_KEY = "fake-gemini-key-for-tests";
Object.assign(process.env, { ELEVENLABS_API_KEY: "fake-el-key", ELEVENLABS_AGENT_ID: "agent_test", GEMINI_API_KEY: FAKE_GEMINI_KEY });
delete process.env.LLM_PROVIDER;
// Production budget, checked before the test overrides below: Gemini ~62s, OpenRouter fallback gets the rest of 95s.
assert.equal(RETRY.deadlineMs, 95_000, "total LLM budget");
assert.equal(Math.round(RETRY.deadlineMs * RETRY.geminiShare), 61_750, "Gemini share with fallback configured");
assert.ok(RETRY.deadlineMs * (1 - RETRY.geminiShare) >= 2 * RETRY.minAttemptMs, "fallback keeps room for an attempt");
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
let orReplies: Reply[] = [];
const calls = { el: 0, gemini: 0, geminiUrls: [] as string[], or: 0, orRequests: [] as { auth: string | null; body: Record<string, unknown> }[] };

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
  if (url === OPENROUTER_URL) {
    calls.or++;
    calls.orRequests.push({ auth: new Headers(init?.headers).get("authorization"), body: JSON.parse(String(init?.body)) });
    const next = orReplies.shift();
    assert.ok(next, `unexpected extra OpenRouter call #${calls.or}`);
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

function scenario(el: Reply, gemini: Reply[], openrouter: Reply[] = []) {
  elReply = el;
  geminiReplies = [...gemini];
  orReplies = [...openrouter];
  calls.el = calls.gemini = calls.or = 0;
  calls.geminiUrls = [];
  calls.orRequests = [];
}

// OpenRouter wire format (OpenAI-compatible chat completions).
const FAKE_OR_KEY = "fake-openrouter-key-for-tests";
const OR_MODEL = "example-provider/example-model";
const orOk = (content = JSON.stringify(EXTRACTION)) => () => json(200, { id: "gen-1", choices: [{ finish_reason: "stop", message: { role: "assistant", content } }] });
const orErr = (code: number, message = "error") => () => json(code, { error: { code, message } });
async function withFallback(fn: () => Promise<void>) {
  Object.assign(process.env, { OPENROUTER_API_KEY: FAKE_OR_KEY, OPENROUTER_MODEL: OR_MODEL });
  try {
    await fn();
  } finally {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_MODEL;
  }
}
const gemini503s = () => Array.from({ length: RETRY.attempts }, () => overloaded);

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

await test("signed out: 401 before ElevenLabs or Gemini are called", async () => {
  scenario(conversation(), []);
  authStub.session.signedIn = false;
  try {
    const res = await post({ conversationId: "conv_signed_out" });
    assert.equal(res.status, 401);
    assert.equal(calls.gemini, 0, "no Gemini call");
  } finally { authStub.session.signedIn = true; }
});

await test("guest demo: signed out but in the guest demo, extraction works", async () => {
  scenario(conversation(), [geminiOk()]);
  authStub.session.signedIn = false;
  authStub.session.guest = true;
  try {
    assert.equal((await post({ conversationId: "conv_guest" })).status, 200);
  } finally { authStub.session.signedIn = true; authStub.session.guest = false; }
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

// ---------- OpenRouter fallback
await test("fallback configured: Gemini success never calls OpenRouter", () => withFallback(async () => {
  scenario(conversation(), [geminiOk()]);
  const { status, data } = await post({ conversationId: "fb_gemini_ok" });
  assert.equal(status, 200);
  assert.equal(calls.or, 0);
  assert.equal(data.profile.personal.name, SECRET_PHRASE);
}));

await test("Gemini 503 followed by OpenRouter success", () => withFallback(async () => {
  scenario(conversation(), gemini503s(), [orOk()]);
  const { status, data } = await post({ conversationId: "fb_503_ok" });
  assert.equal(status, 200);
  assert.equal(calls.gemini, RETRY.attempts, "Gemini retried first");
  assert.equal(calls.or, 1);
  const req = calls.orRequests[0];
  assert.equal(req.auth, `Bearer ${FAKE_OR_KEY}`);
  assert.equal(req.body.model, OR_MODEL);
  const rf = req.body.response_format as { type: string; json_schema: { strict: boolean; schema: Record<string, unknown> } };
  assert.equal(rf.type, "json_schema");
  assert.equal(rf.json_schema.strict, true, "same profile schema, enforced");
  assert.ok(!("$schema" in rf.json_schema.schema));
  assert.deepEqual(req.body.provider, { require_parameters: true });
  // Same validation rules as Gemini output.
  const p: Profile = data.profile;
  assert.equal(p.personal.evidence?.name?.evidence_status, "explicitly_stated");
  assert.equal(p.experience[0].evidence?.source_quote, "I fixed bicycles at Wheelwright Demo Co for three years");
  assert.equal(p.experience[0].evidence?.confidence, 0.9);
  assert.equal(p.skills[0].evidence?.evidence_status, "unconfirmed", "unsupported quote downgraded for the fallback too");
  assert.ok([p.personal, ...p.experience, ...p.skills].every((i) => !i.confirmed));
}));

await test("Gemini 429 and timeout also fall back", () => withFallback(async () => {
  const limited = geminiErr(429, "RESOURCE_EXHAUSTED", "Quota exceeded.", [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "3600s" }]);
  scenario(conversation(), [limited], [orOk()]);
  assert.equal((await post({ conversationId: "fb_429" })).status, 200);
  assert.equal(calls.or, 1);

  const saved = { ...RETRY };
  Object.assign(RETRY, { attemptTimeoutMs: 30 });
  pendingAbort = (signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  const keepAlive = setInterval(() => {}, 1000);
  scenario(conversation(), [], [orOk()]);
  const { status } = await post({ conversationId: "fb_timeout" });
  clearInterval(keepAlive);
  pendingAbort = null;
  Object.assign(RETRY, saved);
  assert.equal(status, 200);
  assert.equal(calls.gemini, 1, "a timeout isn't retried on Gemini");
  assert.equal(calls.or, 1);
}));

await test("both providers failing: sanitized 503, transcript preserved", () => withFallback(async () => {
  scenario(conversation(), gemini503s(), [orErr(503), orErr(502)]);
  const { status, data } = await post({ conversationId: "fb_both" });
  assert.equal(status, 503);
  assert.equal(calls.or, RETRY.fallbackAttempts);
  assert.match(data.error, /Both AI services are temporarily unavailable/);
  assert.equal(data.profile, undefined);
  assert.deepEqual(data.transcript.map((l: { text: string }) => l.text), turns.map((t) => t.message), "user's words come back with the error");
}));

await test("invalid OpenRouter credentials: not retried, clear message", () => withFallback(async () => {
  scenario(conversation(), gemini503s(), [orErr(401, "No auth credentials found")]);
  const { status, data } = await post({ conversationId: "fb_401" });
  assert.equal(status, 503);
  assert.equal(calls.or, 1);
  assert.match(data.error, /backup AI provider rejected OPENROUTER_API_KEY/);
  assert.ok(!data.error.includes(FAKE_OR_KEY));
  assert.ok(Array.isArray(data.transcript));

  scenario(conversation(), gemini503s(), [orErr(402, "Insufficient credits")]);
  const credits = await post({ conversationId: "fb_402" });
  assert.equal(credits.status, 503);
  assert.equal(calls.or, 1);
  assert.match(credits.data.error, /no credits/);
}));

await test("invalid structured output: rejected, never passed through", () => withFallback(async () => {
  scenario(conversation(), gemini503s(), [orOk(JSON.stringify({ ...EXTRACTION, technical_skills: [{ value: 42 }] }))]);
  const schemaBad = await post({ conversationId: "fb_schema" });
  assert.equal(schemaBad.status, 502);
  assert.equal(schemaBad.data.profile, undefined);
  assert.equal(calls.or, 1, "output errors aren't retried");

  scenario(conversation(), gemini503s(), [orOk("Sure! Here is the profile: {")]);
  assert.equal((await post({ conversationId: "fb_notjson" })).status, 502);

  scenario(conversation(), gemini503s(), [orOk("```json\n" + JSON.stringify(EXTRACTION) + "\n```")]);
  assert.equal((await post({ conversationId: "fb_fenced" })).status, 200, "fenced JSON is still the same validated schema");

  scenario(conversation(), [geminiOk("{ not json")], [orOk()]);
  assert.equal((await post({ conversationId: "fb_gemini_badjson" })).status, 502);
  assert.equal(calls.or, 0, "Gemini output errors don't trigger the fallback");
}));

await test("no fallback for Gemini key, model or malformed-request errors", () => withFallback(async () => {
  for (const [code, st, msg] of [[400, "INVALID_ARGUMENT", "API key not valid."], [404, "NOT_FOUND", "model not found"], [400, "INVALID_ARGUMENT", "Request contains an invalid argument."]] as const) {
    scenario(conversation(), [geminiErr(code, st, msg)], [orOk()]);
    const { status } = await post({ conversationId: `fb_nofb_${code}` });
    assert.ok(status === 503 || status === 502);
    assert.equal(calls.or, 0, msg);
  }
  // Provider-side refusal (region/billing) is the provider's problem, so it does fall back.
  scenario(conversation(), [geminiErr(400, "FAILED_PRECONDITION", "User location is not supported for the API use.")], [orOk()]);
  assert.equal((await post({ conversationId: "fb_region" })).status, 200);
  assert.equal(calls.or, 1);
}));

await test("OpenRouter upstream error inside a 200 is retried", () => withFallback(async () => {
  scenario(conversation(), gemini503s(), [() => json(200, { error: { code: 503, message: "upstream overloaded" } }), orOk()]);
  assert.equal((await post({ conversationId: "fb_200err" })).status, 200);
  assert.equal(calls.or, 2);
}));

await test("duplicate requests with fallback: one extraction", () => withFallback(async () => {
  scenario(conversation(), gemini503s(), [orOk()]);
  const [a, b] = await Promise.all([post({ conversationId: "fb_dup" }), post({ conversationId: "fb_dup" })]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(calls.el, 1);
  assert.equal(calls.gemini, RETRY.attempts);
  assert.equal(calls.or, 1, "one fallback call, not two");
}));

await test("empty extraction never replaces a profile", async () => {
  const empty = { ...EXTRACTION, full_name: null, professional_headline: null, work_experience: [], technical_skills: [] };
  scenario(conversation(), [geminiOk(JSON.stringify(empty))]);
  const { status, data } = await post({ conversationId: "empty_profile" });
  assert.equal(status, 422);
  assert.equal(data.profile, undefined);
  assert.ok(Array.isArray(data.transcript));
});

await test("OpenRouter config validation", async () => {
  assert.equal(openRouterConfig({}), null, "optional");
  assert.deepEqual(openRouterConfig({ OPENROUTER_API_KEY: "k", OPENROUTER_MODEL: "a/b-1.5:free" }), { apiKey: "k", model: "a/b-1.5:free" });
  assert.throws(() => openRouterConfig({ OPENROUTER_API_KEY: "k" }), /half-configured/);
  assert.throws(() => openRouterConfig({ OPENROUTER_MODEL: "a/b" }), /half-configured/);
  assert.throws(() => openRouterConfig({ OPENROUTER_API_KEY: '"k"', OPENROUTER_MODEL: "a/b" }), /spaces, line breaks or quotes/);
  for (const bad of ["gpt", " a/b", '"a/b"']) assert.throws(() => openRouterConfig({ OPENROUTER_API_KEY: "k", OPENROUTER_MODEL: bad }), /model ID/);
  process.env.OPENROUTER_API_KEY = FAKE_OR_KEY;
  scenario(conversation(), []);
  const { status } = await post({ conversationId: "fb_half" });
  delete process.env.OPENROUTER_API_KEY;
  assert.equal(status, 503);
  assert.equal(calls.gemini + calls.or, 0, "reported before any LLM call");
});

await test("logs carry no key, transcript or candidate data", () => {
  const all = logs.join("\n");
  assert.ok(logs.some((l) => l.includes("[llm] provider=gemini attempt=1 status=503")), "provider, attempt and status are logged");
  assert.ok(logs.some((l) => l.includes("[llm] provider=openrouter attempt=1 status=401")));
  for (const secret of [FAKE_GEMINI_KEY, FAKE_OR_KEY, "fake-el-key", SECRET_PHRASE, "Wheelwright", "bicycles", "Never said this"]) assert.ok(!all.includes(secret), "log leak");
});

process.stdout.write(`check-profile-route: ${results.length} passed\n${results.map((r) => `  ok  ${r}`).join("\n")}\n`);
