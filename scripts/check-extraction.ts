// Run: npm run check:extraction. No network, no API keys: checks the evidence guard and the mapping
// that turn an LLM extraction into an unconfirmed Profile.
import assert from "node:assert/strict";
import { ExtractionSchema, toProfile, type Extraction } from "../src/lib/server/extract-profile";
import type { TranscriptLine } from "../src/lib/voice/types";

const lines: TranscriptLine[] = [
  { id: "1", speaker: "agent", text: "What's your full name? Do you know React?", at: 0 },
  { id: "2", speaker: "user", text: "My name is Ravi Kumar. I worked at Infosys as a support engineer.", at: 1 },
  { id: "3", speaker: "user", text: "I think I'm pretty good with Excel, maybe.", at: 2 },
];

const raw: Extraction = {
  full_name: { value: "Ravi Kumar", source_quote: "my name is RAVI kumar", evidence_status: "explicitly_stated", confidence: 0.98 },
  professional_headline: { value: "Support Engineer", source_quote: "support engineer", evidence_status: "inferred", confidence: 7 }, // out of range
  summary: null,
  education: [],
  work_experience: [{ value: { role: "Support Engineer", organization: "Infosys", period: "", highlights: [] }, source_quote: "I worked at Infosys as a support engineer.", evidence_status: "explicitly_stated", confidence: 0.9 }],
  projects: [],
  // Quote only appears in Vox's question, not the user's words: must not count as evidence.
  technical_skills: [{ value: "React", source_quote: "Do you know React?", evidence_status: "explicitly_stated", confidence: 0.9 }],
  soft_skills: [],
  certifications: [],
  achievements: [],
  career_interests: [{ value: "Excel", source_quote: "", evidence_status: "inferred", confidence: 0.5 }],
};

const p = toProfile(ExtractionSchema.parse(raw), lines);

assert.equal(p.source, "live");
assert.equal(p.personal.name, "Ravi Kumar");
assert.equal(p.personal.evidence?.name?.evidence_status, "explicitly_stated", "case/punctuation-insensitive quote match");
assert.equal(p.personal.evidence?.headline?.confidence, 1, "confidence clamped to 0..1");
assert.equal(p.personal.summary, "", "missing summary stays empty, never invented");
assert.equal(p.experience[0].company, "Infosys");
assert.equal(p.skills[0].evidence?.evidence_status, "unconfirmed", "agent-only quote is not evidence");
assert.ok(p.skills[0].evidence!.confidence <= 0.3);
assert.equal(p.skills[0].level, 0, "skill level is never guessed");
assert.equal(p.interests[0].evidence?.evidence_status, "unconfirmed", "empty quote is unconfirmed");
assert.ok([p.personal, ...p.experience, ...p.skills, ...p.interests].every((i) => !i.confirmed), "everything starts unconfirmed");
assert.throws(() => ExtractionSchema.parse({ ...raw, education: "x" }), "schema rejects malformed provider output");

console.log("check-extraction: all assertions passed");
