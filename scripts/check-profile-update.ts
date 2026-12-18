// npm run check:profile-update — offline checks for incremental "Tell Vox" merges (fictional data, no network).
import assert from "node:assert/strict";
import { applyDecisions, isEmptyResult, propose, type Decision, type UpdateResult } from "../src/features/profile-update/merge";
import type { Evidence, Profile } from "../src/lib/types";
import { toUpdate, UpdateExtractionSchema } from "../src/lib/server/extract-profile";
import { existingRefs } from "../src/features/profile-update/merge";

const ev = (q: string): Evidence => ({ source_quote: q, evidence_status: "explicitly_stated", confidence: 0.9 });
const sk = (name: string, confirmed = true) => ({ id: `s-${name}`, name, level: 3, kind: "technical" as const, confirmed, evidence: ev(`I know ${name}`) });
const empty = (): Profile => ({ personal: { name: "", headline: "", email: "", phone: "", location: "", summary: "", confirmed: false },
  education: [], experience: [], projects: [], skills: [], achievements: [], certifications: [], interests: [] });

const base: Profile = {
  ...empty(),
  source: "live",
  personal: { name: "Testa Demoworth", headline: "Electrician", email: "", phone: "", location: "Hyderabad", summary: "", confirmed: true, evidence: { name: ev("I am Testa Demoworth") } },
  skills: ["House wiring", "Safety", "Fault finding", "Driving", "Typing", "MS Excel", "Stitching", "Painting", "Plumbing", "Customer service"].map((n) => sk(n)),
  projects: [{ id: "p1", name: "Village street lights", description: "Rewired 20 lamps", tech: "", confirmed: true, evidence: ev("we rewired the street lights") }],
  experience: [{ id: "e1", role: "Electrician", company: "Brightline (fictional)", period: "2019 — 2022", bullets: ["Installed wiring"], confirmed: true, evidence: ev("I worked at Brightline") }],
};
const prefs = { location: "", employment_type: "" as const };
const result = (patch: Partial<Profile>, extra: Partial<UpdateResult> = {}): UpdateResult => ({ additions: { ...empty(), ...patch }, corrections: [], prefs: {}, ...extra });
const decide = (ids: string[], d: Decision) => Object.fromEntries(ids.map((i) => [i, d]));
const snapshot = JSON.stringify(base);

// 1. Add one new skill to a profile with 10 confirmed skills
let r = result({ skills: [sk("Solar panel fitting", false)] });
let props = propose(base, prefs, r);
assert.equal(props.length, 1); assert.equal(props[0].kind, "add");
assert.equal(props[0].kind === "add" && props[0].item.confirmed, false, "new items start unconfirmed");
assert.equal(JSON.stringify(base), snapshot, "proposing never mutates the profile");

// 2. Confirm it: 11 skills, all 10 originals still confirmed with their evidence
let out = applyDecisions(base, prefs, props, decide([props[0].id], "confirm"));
assert.equal(out.profile.skills.length, 11);
assert.ok(base.skills.every((o) => out.profile.skills.some((n) => n.id === o.id && n.confirmed && n.evidence?.source_quote === o.evidence?.source_quote)));
assert.ok(out.profile.skills.find((s) => s.name === "Solar panel fitting")?.evidence?.source_quote, "new item keeps its evidence");
assert.deepEqual(out.profile.projects, base.projects); assert.deepEqual(out.profile.personal, base.personal);

// 3. Reject it: profile identical
out = applyDecisions(base, prefs, props, decide([props[0].id], "reject"));
assert.equal(JSON.stringify(out.profile), snapshot, "rejecting leaves the profile unchanged");

// 4. Duplicate skill ("house-wiring", "SAFETY") and repeat within one talk are detected
props = propose(base, prefs, result({ skills: [sk("house-wiring", false), sk("SAFETY", false), sk("Solar", false), sk("solar", false)] }));
assert.deepEqual(props.map((p) => p.kind), ["duplicate", "duplicate", "add"]);
out = applyDecisions(base, prefs, props, decide(props.map((p) => p.id), "confirm"));
assert.equal(out.profile.skills.filter((s) => /wiring/i.test(s.name)).length, 1, "no duplicate skill inserted");

// 5. Correction: not applied until confirmed; old value preserved before
r = result({}, { corrections: [{ target_id: "s-MS Excel", section: "skills", field: "name", new_value: "MS Excel and Word", evidence: ev("Excel and Word actually") }] });
props = propose(base, prefs, r);
assert.equal(props[0].kind, "correct");
assert.equal(props[0].kind === "correct" && props[0].oldValue, "MS Excel");
assert.equal(base.skills.find((s) => s.id === "s-MS Excel")?.name, "MS Excel", "old value kept while pending");
assert.equal(applyDecisions(base, prefs, props, {}).profile.skills.find((s) => s.id === "s-MS Excel")?.name, "MS Excel", "undecided = unchanged");
out = applyDecisions(base, prefs, props, decide([props[0].id], "confirm"));
assert.equal(out.profile.skills.find((s) => s.id === "s-MS Excel")?.name, "MS Excel and Word");
// bad corrections are dropped: unknown target, disallowed field
assert.equal(propose(base, prefs, result({}, { corrections: [
  { target_id: "nope", section: "skills", field: "name", new_value: "X", evidence: ev("x") },
  { target_id: "s-Typing", section: "skills", field: "confirmed", new_value: "true", evidence: ev("x") },
] })).length, 0);

// 6. New project preserves existing; duplicate project only fills empty fields, never overwrites
props = propose(base, prefs, result({ projects: [
  { id: "n1", name: "School solar roof", description: "Fitted 6 panels", tech: "", confirmed: false, evidence: ev("solar roof at the school") },
  { id: "n2", name: "village street lights", description: "DIFFERENT TEXT", tech: "Multimeter", confirmed: false, evidence: ev("multimeter") },
] }));
assert.deepEqual(props.map((p) => p.kind), ["add", "duplicate"]);
out = applyDecisions(base, prefs, props, decide(props.map((p) => p.id), "confirm"));
assert.equal(out.profile.projects.length, 2);
const lights = out.profile.projects.find((p) => p.id === "p1")!;
assert.equal(lights.description, "Rewired 20 lamps", "confirmed value not overwritten by a duplicate");
assert.equal(lights.tech, "Multimeter", "empty field filled");
assert.ok(lights.confirmed && lights.evidence?.source_quote === "we rewired the street lights");

// 7. Empty extraction proposes nothing
assert.ok(isEmptyResult(result({})));
assert.equal(propose(base, prefs, result({})).length, 0);

// Preferences
props = propose(base, prefs, result({}, { prefs: { location: { value: "Warangal", evidence: ev("near Warangal") } } }));
assert.equal(props[0].kind, "pref");
assert.equal(applyDecisions(base, prefs, props, decide([props[0].id], "confirm")).jobPrefs.location, "Warangal");

// Server mapping: Vox's words are never evidence; corrections must point at a real item + allowed field.
const lines = [
  { id: "1", speaker: "agent" as const, text: "Do you also know solar panel fitting and welding?", at: 0 },
  { id: "2", speaker: "user" as const, text: "Yes, I learned solar panel fitting last year. And my Excel skill is really Excel and Word.", at: 1 },
];
const it = <T,>(value: T, q: string) => ({ value, source_quote: q, evidence_status: "explicitly_stated" as const, confidence: 0.9 });
const up = toUpdate(UpdateExtractionSchema.parse({
  full_name: it("Someone Else", "x"), professional_headline: null, summary: null, education: [], work_experience: [], projects: [], soft_skills: [],
  certifications: [], achievements: [], career_interests: [],
  technical_skills: [it("Solar panel fitting", "I learned solar panel fitting last year"), it("Welding", "solar panel fitting and welding?")],
  corrections: [it({ target_id: "s-MS Excel", field: "name", new_value: "MS Excel and Word" }, "my Excel skill is really Excel and Word"),
                it({ target_id: "made-up", field: "name", new_value: "X" }, "x"),
                it({ target_id: "s-Typing", field: "confirmed", new_value: "true" }, "x")],
  preferred_location: null, preferred_employment_type: it("part_time", "not said"),
}), lines, existingRefs(base));
assert.equal(up.additions.personal.name, "", "update never sets the name directly");
assert.equal(up.additions.skills.find((s) => s.name === "Welding")?.evidence?.evidence_status, "unconfirmed", "quote from Vox only = not evidence");
assert.equal(up.additions.skills.find((s) => s.name === "Solar panel fitting")?.evidence?.evidence_status, "explicitly_stated");
assert.ok(up.additions.skills.every((s) => !s.confirmed), "extracted items start unconfirmed");
assert.deepEqual(up.corrections.map((c) => c.target_id), ["s-MS Excel"], "invented targets / disallowed fields dropped");
assert.equal(up.prefs.employment_type?.evidence.evidence_status, "unconfirmed", "preference without the user's words is flagged");

console.log("check:profile-update passed");
