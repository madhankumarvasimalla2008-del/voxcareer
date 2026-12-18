// Pure merge logic for incremental "Tell Vox" updates. Never replaces a profile: it only proposes
// changes, and applies the ones the user explicitly confirmed.
import type { JobPrefs } from "../jobs/types";
import { LIST_SECTIONS, type Evidence, type ListSection, type Profile } from "../../lib/types";
import { EDITABLE, type Correction, type ExistingRef, type Target } from "./fields";

type Item = Record<string, unknown> & { id: string; confirmed: boolean; evidence?: Evidence };

/** Server → client result of an update extraction. `additions` is a partial profile of NEW items only. */
export type UpdateResult = {
  additions: Profile;
  corrections: Correction[];
  prefs: { location?: { value: string; evidence: Evidence }; employment_type?: { value: JobPrefs["employment_type"]; evidence: Evidence } };
};

export type Proposal =
  | { id: string; kind: "add"; section: ListSection; item: Item }
  /** Same thing already in the profile. `fills` = empty fields / new highlights it would add. Never overwrites. */
  | { id: string; kind: "duplicate"; section: ListSection; item: Item; existingId: string; existingLabel: string; fills: Record<string, unknown> }
  | { id: string; kind: "correct"; section: Target; targetId: string; targetLabel: string; field: string; oldValue: string; newValue: string; evidence: Evidence }
  | { id: string; kind: "pref"; field: keyof JobPrefs; oldValue: string; newValue: string; evidence: Evidence };

export type Decision = "confirm" | "reject";

/* ---------- labels + duplicate detection ---------- */

const KEY: Record<ListSection, (i: Item) => string> = {
  skills: (i) => `${i.name}`,
  experience: (i) => `${i.role} ${i.company}`,
  education: (i) => `${i.degree} ${i.school}`,
  projects: (i) => `${i.name}`,
  achievements: (i) => `${i.title}`,
  certifications: (i) => `${i.name}`,
  interests: (i) => `${i.title}`,
};
export const label = (section: ListSection, i: Item) => KEY[section](i).replace(/\s+/g, " ").trim();

const norm = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}+#]+/gu, " ").trim();
// ponytail: equality or containment (min 4 chars) of normalised labels; add fuzzy/semantic matching if real data needs it.
export function similar(a: string, b: string) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return s.length >= 4 && ` ${l} `.includes(` ${s} `);
}

export function existingRefs(p: Profile): ExistingRef[] {
  return [
    { id: "personal", section: "personal" as const, label: [p.personal.name, p.personal.headline].filter(Boolean).join(" · ") || "Personal details" },
    ...LIST_SECTIONS.flatMap((s) => (p[s] as unknown as Item[]).map((i) => ({ id: i.id, section: s, label: label(s, i).slice(0, 200) }))),
  ];
}

/* ---------- propose ---------- */

let seq = 0;
const pid = () => `chg-${Date.now().toString(36)}-${(seq++).toString(36)}`;
const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

export function propose(existing: Profile, prefs: JobPrefs, r: UpdateResult): Proposal[] {
  const out: Proposal[] = [];

  for (const section of LIST_SECTIONS) {
    const have = existing[section] as unknown as Item[];
    const seen: Item[] = [];
    for (const raw of r.additions[section] as unknown as Item[]) {
      const item = { ...raw, confirmed: false }; // everything new starts unconfirmed
      if (!label(section, item) || seen.some((s) => similar(label(section, s), label(section, item)))) continue; // empty or repeated in this talk
      seen.push(item);
      const dup = have.find((h) => similar(label(section, h), label(section, item)));
      if (!dup) { out.push({ id: pid(), kind: "add", section, item }); continue; }
      const fills: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(item)) {
        if (["id", "confirmed", "evidence", "level", "kind"].includes(k) || empty(v)) continue;
        if (k === "bullets" && Array.isArray(v) && Array.isArray(dup.bullets)) {
          const added = (v as string[]).filter((b) => !(dup.bullets as string[]).some((d) => similar(d, b)));
          if (added.length) fills.bullets = added;
        } else if (empty(dup[k])) fills[k] = v;
      }
      out.push({ id: pid(), kind: "duplicate", section, item, existingId: dup.id, existingLabel: label(section, dup), fills });
    }
  }

  for (const c of r.corrections) {
    if (!EDITABLE[c.section]?.includes(c.field)) continue;
    const target = c.section === "personal" ? (existing.personal as unknown as Item) : (existing[c.section] as unknown as Item[]).find((i) => i.id === c.target_id);
    if (!target) continue; // pointed at something that doesn't exist: drop, never guess
    const oldValue = String(target[c.field] ?? "");
    if (!c.new_value.trim() || norm(oldValue) === norm(c.new_value)) continue;
    out.push({ id: pid(), kind: "correct", section: c.section, targetId: target.id ?? "personal", field: c.field,
      targetLabel: c.section === "personal" ? "Personal details" : label(c.section, target), oldValue, newValue: c.new_value.trim(), evidence: c.evidence });
  }

  for (const field of ["location", "employment_type"] as const) {
    const p = r.prefs[field];
    if (p && p.value && p.value !== prefs[field]) out.push({ id: pid(), kind: "pref", field, oldValue: prefs[field], newValue: p.value, evidence: p.evidence });
  }
  return out;
}

/* ---------- apply (only confirmed decisions) ---------- */

export function applyDecisions(profile: Profile, prefs: JobPrefs, proposals: Proposal[], decisions: Record<string, Decision>) {
  const p = structuredClone(profile);
  const jp = { ...prefs };
  for (const c of proposals) {
    if (decisions[c.id] !== "confirm") continue;
    if (c.kind === "add") {
      (p[c.section] as unknown as Item[]).push({ ...c.item, id: crypto.randomUUID(), confirmed: true }); // the user just confirmed it
    } else if (c.kind === "duplicate") {
      const t = (p[c.section] as unknown as Item[]).find((i) => i.id === c.existingId);
      if (!t) continue;
      for (const [k, v] of Object.entries(c.fills)) t[k] = k === "bullets" ? [...((t.bullets as string[]) ?? []), ...(v as string[])] : v;
      // keeps the existing item's id, confirmed flag and evidence
    } else if (c.kind === "correct") {
      if (c.section === "personal") {
        (p.personal as unknown as Record<string, unknown>)[c.field] = c.newValue;
        if (c.field === "name" || c.field === "headline" || c.field === "summary") p.personal.evidence = { ...p.personal.evidence, [c.field]: c.evidence };
      } else {
        const t = (p[c.section] as unknown as Item[]).find((i) => i.id === c.targetId);
        if (!t) continue;
        Object.assign(t, { [c.field]: c.newValue, confirmed: true, evidence: c.evidence });
      }
    } else {
      (jp as Record<string, string>)[c.field] = c.newValue;
    }
  }
  return { profile: p, jobPrefs: jp };
}

/** True when the result carries nothing at all (empty or failed extraction must never touch the profile). */
export const isEmptyResult = (r: UpdateResult) =>
  LIST_SECTIONS.every((s) => r.additions[s].length === 0) && r.corrections.length === 0 && !r.prefs.location && !r.prefs.employment_type;

/* ---------- persisted state (lives in the existing CareerProvider store) ---------- */

export type PendingUpdate = {
  conversationId: string;
  focus: import("./fields").Focus;
  status: "extracting" | "failed" | "review";
  error?: string;
  proposals: Proposal[];
  decisions: Record<string, Decision>;
};
export type ProfileUndo = { profile: Profile; jobPrefs: JobPrefs; at: string; changes: number };

/** A duplicate with nothing new to add needs no decision: it is shown as "already in your profile". */
export const needsDecision = (c: Proposal) => !(c.kind === "duplicate" && Object.keys(c.fills).length === 0);
