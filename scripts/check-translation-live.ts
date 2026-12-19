// Run: npm run check:translation-live. ONE real translation call (Gemini first, OpenRouter fallback if configured)
// on a SYNTHETIC resume. Prints TEST SKIPPED without GEMINI_API_KEY. Records only provider host + HTTP status
// per call (never bodies or keys). Never put real candidate data here: free-tier prompts may be used by providers.
import assert from "node:assert/strict";
import { keepTerms, missingTexts } from "../src/features/resume-i18n/translate";
import { HttpError } from "../src/lib/server/elevenlabs";
import { translateItems } from "../src/lib/server/translate-resume";
import type { Profile } from "../src/lib/types";

try { process.loadEnvFile(".env.local"); } catch {} // optional: keys may come from the shell instead
if (!process.env.GEMINI_API_KEY) {
  console.log("TEST SKIPPED: GEMINI_API_KEY is not set, no request was made.");
  process.exit(0);
}

// Provider trace: host and status only.
const trace: string[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const host = new URL(String(input instanceof Request ? input.url : input)).host;
  const provider = host.includes("googleapis") ? "gemini" : host.includes("openrouter") ? "openrouter" : host;
  try {
    const res = await realFetch(input, init);
    trace.push(`${provider} ${res.status}`);
    return res;
  } catch (e) {
    trace.push(`${provider} ${e instanceof Error ? e.name : "error"}`);
    throw e;
  }
}) as typeof fetch;
console.warn = () => {}; // the provider layer's own [llm] lines duplicate the trace

// Synthetic Telugu resume for the fictional "Divyaa".
const profile: Profile = {
  source: "live",
  personal: { name: "Divyaa", headline: "కస్టమర్ సపోర్ట్ ఎగ్జిక్యూటివ్", summary: "Divyaa కి 4 సంవత్సరాల కస్టమర్ సపోర్ట్ అనుభవం ఉంది.", email: "", phone: "", location: "గుంటూరు", confirmed: true },
  education: [{ id: "e1", school: "ఉదాహరణ డిగ్రీ కళాశాల", degree: "బి.కామ్", period: "2015 – 2018", detail: "", confirmed: true }],
  experience: [{ id: "x1", role: "కస్టమర్ సపోర్ట్ ఎగ్జిక్యూటివ్", company: "డెమో టెలికాం", period: "2019 – 2023", bullets: ["రోజుకు 60 కాల్స్ తీసుకున్నాను.", "కొత్తగా చేరిన 5 మందికి శిక్షణ ఇచ్చాను."], confirmed: true }],
  projects: [], achievements: [], interests: [],
  skills: [{ id: "s1", name: "MS Excel", level: 0, confirmed: true }, { id: "s2", name: "సమస్యల పరిష్కారం", level: 0, confirmed: true }],
  certifications: [],
};

const texts = missingTexts(profile, "en", {}, "te");
const items = texts.map((text, i) => ({ id: `t${i}`, text }));
const keep = keepTerms(profile.personal.name, texts);
const safe = (e: unknown) => (e instanceof HttpError ? `${e.status} ${e.message}` : e instanceof assert.AssertionError ? `assertion failed: ${e.message}` : e instanceof Error ? e.name : typeof e);

const started = Date.now();
try {
  assert.ok(!texts.includes("Divyaa"), "the name itself is never sent");
  assert.deepEqual(keep, ["Divyaa"]);
  const { translations, unverified } = await translateItems("en", items, keep);
  console.log(`Provider calls: ${trace.join(" → ")}  (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  console.log(`Items: ${items.length} sent, ${Object.keys(translations).length} verified, ${unverified.length} kept in the original language`);
  for (const { id, text } of items) console.log(`  ${text}  →  ${translations[id] ?? "(kept original)"}`); // synthetic data only
  for (const t of Object.values(translations)) assert.ok(!/[\u0C00-\u0C7F]/.test(t), "translated text is English");
  const summary = translations[items.find((i) => i.text === profile.personal.summary)!.id];
  if (summary) assert.ok(summary.includes("Divyaa") && summary.includes("4"), "name and number kept inside the summary");
  console.log("LIVE TRANSLATION SUCCEEDED: name kept exactly, all used items passed the accuracy checks.");
} catch (e) {
  console.error(`Provider calls: ${trace.join(" → ") || "none"}  (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  console.error(`TEST FAILED: ${safe(e)}`);
  process.exitCode = 1; // not process.exit(): exiting while fetch sockets close crashes Node on Windows
}
