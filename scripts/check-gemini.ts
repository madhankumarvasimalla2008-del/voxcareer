// Run: npm run check:gemini. Live API integration test: calls Gemini with a SYNTHETIC transcript.
// Prints TEST SKIPPED (exit 0) without GEMINI_API_KEY, LIVE GEMINI API CALL SUCCEEDED or TEST FAILED (exit 1). Never put real candidate data here: free-tier prompts may be used by Google.
import assert from "node:assert/strict";
import { extractProfile, GEMINI_MODEL } from "../src/lib/server/extract-profile";
import { HttpError } from "../src/lib/server/elevenlabs";
import type { TranscriptLine } from "../src/lib/voice/types";

try { process.loadEnvFile(".env.local"); } catch {} // optional: the key may come from the shell instead

if (!process.env.GEMINI_API_KEY) {
  console.log("TEST SKIPPED: GEMINI_API_KEY is not set, no Gemini request was made.");
  process.exit(0);
}
process.env.LLM_PROVIDER = "gemini";

// Synthetic person: fictional name, employer and school.
const lines: TranscriptLine[] = [
  { id: "1", speaker: "agent", text: "What's your name, and do you have any AWS certifications?", at: 0 },
  { id: "2", speaker: "user", text: "I'm Testa Demoworth. I studied computer science at Example State University.", at: 1 },
  { id: "3", speaker: "user", text: "I worked two years at Fakecorp Labs as a junior web developer, mostly building React dashboards.", at: 2 },
  { id: "4", speaker: "user", text: "No, I don't have any certifications.", at: 3 },
];

/** Safe to print: HttpError messages are user-facing by design; anything else prints its type only
 *  (SDK/upstream messages can echo request content). Never prints the key or transcript. */
function safeError(e: unknown): string {
  if (e instanceof HttpError) return `${e.status} ${e.message}`;
  if (e instanceof assert.AssertionError) return `assertion failed: ${e.generatedMessage ? "(values hidden)" : e.message}`;
  return e instanceof Error ? e.constructor.name : typeof e;
}

try {
  const p = await extractProfile(lines); // real network request to Gemini
  const all = [p.personal, ...p.education, ...p.experience, ...p.skills, ...p.certifications, ...p.projects, ...p.achievements, ...p.interests];

  assert.equal(p.source, "live");
  assert.match(p.personal.name, /Testa Demoworth/);
  assert.ok(p.experience.some((e) => /Fakecorp/i.test(e.company)), "stated job extracted");
  assert.equal(p.certifications.length, 0, "no invented certifications (user said none; AWS came only from Vox)");
  assert.ok(!p.skills.some((s) => /aws/i.test(s.name) && s.evidence?.evidence_status !== "unconfirmed"), "agent-only mention is not evidence");
  assert.ok(all.every((i) => !i.confirmed), "everything starts unconfirmed");
  for (const i of [...p.education, ...p.experience, ...p.skills]) {
    assert.ok(i.evidence, "every item carries evidence");
    assert.equal(typeof i.evidence.source_quote, "string");
    assert.ok(["explicitly_stated", "inferred", "unconfirmed"].includes(i.evidence.evidence_status));
    assert.ok(i.evidence.confidence >= 0 && i.evidence.confidence <= 1);
  }
  console.log(`LIVE GEMINI API CALL SUCCEEDED: model ${GEMINI_MODEL}, all assertions passed.`);
} catch (e) {
  console.error(`TEST FAILED: ${safeError(e)}`);
  process.exitCode = 1; // not process.exit(): exiting while fetch sockets close crashes Node on Windows
}
