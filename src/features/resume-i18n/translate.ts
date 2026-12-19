// Resume language switcher: pure helpers shared by the resume page, /api/resume/translate and the checks.
// The original profile is never modified: translations live in a separate cache keyed by source text.
import type { Profile } from "@/lib/types";

export type ResumeLang = "original" | "en" | "te" | "hi";
export type TargetLang = Exclude<ResumeLang, "original">;

export const RESUME_LANGS: { id: ResumeLang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "te", label: "తెలుగు" },
  { id: "hi", label: "हिन्दी" },
  { id: "original", label: "Original language" },
];
export const LANGUAGE_NAME: Record<TargetLang, string> = { en: "English", te: "Telugu", hi: "Hindi" };
export const isTargetLang = (v: unknown): v is TargetLang => v === "en" || v === "te" || v === "hi";

export type SectionLabels = Record<"profile" | "experience" | "projects" | "education" | "skills" | "achievements" | "certifications" | "contact", string>;
export const RESUME_LABELS: Record<TargetLang, SectionLabels> = {
  en: { profile: "Profile", experience: "Experience", projects: "Projects", education: "Education", skills: "Skills", achievements: "Achievements", certifications: "Certifications", contact: "Contact" },
  te: { profile: "ప్రొఫైల్", experience: "అనుభవం", projects: "ప్రాజెక్టులు", education: "విద్య", skills: "నైపుణ్యాలు", achievements: "విజయాలు", certifications: "సర్టిఫికేషన్లు", contact: "సంప్రదింపు" },
  hi: { profile: "प्रोफ़ाइल", experience: "अनुभव", projects: "परियोजनाएँ", education: "शिक्षा", skills: "कौशल", achievements: "उपलब्धियाँ", certifications: "प्रमाणपत्र", contact: "संपर्क" },
};

/** source text → translation; null = the translation failed verification, so the original text is shown. */
export type TranslationCache = Record<string, string | null>;

/**
 * Visits every resume text field. Skipped: the candidate's name (kept exactly as written in every language,
 * never transliterated), email and phone (never translated or sent anywhere), and interests (not on the resume).
 */
function eachText(p: Profile, visit: (text: string, set: (v: string) => void) => void) {
  const f = <T,>(o: T, k: keyof T) => typeof o[k] === "string" && visit(o[k] as string, (v) => { (o[k] as string) = v; });
  for (const k of ["headline", "summary", "location"] as const) f(p.personal, k);
  for (const e of p.experience) { f(e, "role"); f(e, "company"); f(e, "period"); e.bullets.forEach((b, i) => visit(b, (v) => { e.bullets[i] = v; })); }
  for (const e of p.education) { f(e, "school"); f(e, "degree"); f(e, "period"); f(e, "detail"); }
  for (const x of p.projects) { f(x, "name"); f(x, "description"); f(x, "tech"); }
  for (const s of p.skills) f(s, "name");
  for (const a of p.achievements) { f(a, "title"); f(a, "detail"); }
  for (const c of p.certifications) { f(c, "name"); f(c, "issuer"); f(c, "year"); }
}

export function resumeTexts(p: Profile): string[] {
  const out = new Set<string>();
  eachText(p, (t) => { if (t.trim()) out.add(t); });
  return [...out];
}

const LATIN_SOURCE = new Set(["es", "fr", "pt", "de"]); // Latin-script languages other than English
const TARGET_SCRIPT: Record<"te" | "hi", RegExp> = { te: /\p{Script=Telugu}/u, hi: /\p{Script=Devanagari}/u };
const TARGET_SCRIPT_ALL: Record<"te" | "hi", RegExp> = { te: /\p{Script=Telugu}/gu, hi: /\p{Script=Devanagari}/gu };

/**
 * Whether a text has to go to the translator. Already-target text (e.g. "React" or "Infosys" for an English
 * resume from a Telugu interview) is kept as is, which saves AI calls. `sourceLang` = the interview language.
 */
export function needsTranslation(target: TargetLang, text: string, sourceLang: string): boolean {
  if (!/\p{L}/u.test(text)) return false; // numbers, dates, punctuation only
  const nonLatin = text.replace(/\p{Script=Latin}/gu, "");
  if (target === "en") return /\p{L}/u.test(nonLatin) || LATIN_SOURCE.has(sourceLang);
  const others = nonLatin.replace(TARGET_SCRIPT_ALL[target], "");
  return !(TARGET_SCRIPT[target].test(text) && !/\p{L}/u.test(others));
}

/** Source texts for `target` that still need a translation (not cached, not already in the target language). */
export function missingTexts(p: Profile, target: TargetLang, cache: TranslationCache, sourceLang: string): string[] {
  return resumeTexts(p).filter((t) => !(t in cache) && needsTranslation(target, t, sourceLang));
}

/** A translated copy of the profile. The original is untouched; failed or missing translations fall back to it. */
export function applyTranslations(p: Profile, cache: TranslationCache): Profile {
  const copy = structuredClone(p);
  eachText(copy, (t, set) => { const v = cache[t]; if (typeof v === "string") set(v); });
  return copy;
}

/** Merge new translations and drop entries whose source text is no longer in the profile (keeps the cache bounded). */
export function mergeCache(prev: TranslationCache | undefined, add: TranslationCache, current: string[]): TranslationCache {
  const keep = new Set(current);
  return Object.fromEntries(Object.entries({ ...prev, ...add }).filter(([k]) => keep.has(k)));
}

// ---------- Accuracy constraints, checked on every translated item before it's used

const INDIC_DIGITS = /[\u0966-\u096F\u0C66-\u0C6F]/g; // Devanagari and Telugu digits
const asciiDigits = (s: string) => s.replace(INDIC_DIGITS, (d) => { const c = d.charCodeAt(0); return String(c - (c >= 0x0c66 ? 0x0c66 : 0x0966)); });
const numbers = (s: string) => new Set(asciiDigits(s).match(/\d+(?:[.,]\d+)?/g) ?? []);

/**
 * A translation is only used when it keeps every number the source has and adds none (no inflated years,
 * percentages or counts), isn't empty, and isn't padded far beyond the source (embellishment).
 */
export function verifyTranslation(source: string, translated: string, keep: string[] = []): boolean {
  const out = translated.trim();
  if (!out) return !/\p{L}/u.test(source);
  if (keep.some((k) => source.includes(k) && !out.includes(k))) return false; // e.g. the candidate's name, exactly as written
  const a = numbers(source), b = numbers(out);
  if (a.size !== b.size || [...a].some((n) => !b.has(n))) return false;
  return out.length <= source.length * 4 + 40;
}

/** Exact terms the translation must copy unchanged: the candidate's name, when the batch mentions it. */
export function keepTerms(name: string, batch: string[]): string[] {
  const n = name.trim();
  return n && batch.some((t) => t.includes(n)) ? [n] : [];
}

/** Request limits, shared by the client batching and the server validation. */
export const LIMITS = { items: 150, chars: 30_000, itemChars: 2_000 };

/** The next batch to send (as many missing texts as fit the limits), plus texts too long to send at all. */
export function nextBatch(missing: string[]): { send: string[]; tooLong: string[] } {
  const send: string[] = [];
  const tooLong = missing.filter((t) => t.length > LIMITS.itemChars); // stay in the original language
  let chars = 0;
  for (const t of missing) {
    if (t.length > LIMITS.itemChars) continue;
    if (send.length >= LIMITS.items || chars + t.length > LIMITS.chars) break;
    send.push(t);
    chars += t.length;
  }
  return { send, tooLong };
}
