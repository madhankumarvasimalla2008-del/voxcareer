// Pure helpers behind cloud persistence (no React, no database access), tested by scripts/check-accounts.ts.
import { LIST_SECTIONS, type Prefs, type Profile, type TemplateId } from "./types";
import type { TranscriptLine } from "./voice/types";
import type { FindWorkPrefs, JobApplication, JobListing, JobPrefs, JobReport } from "@/features/jobs/types";
import type { PendingUpdate, ProfileUndo } from "@/features/profile-update/merge";
import type { ResumeLang, TargetLang, TranslationCache } from "@/features/resume-i18n/translate";
import type { WorkerOnboardingDraft } from "@/features/worker-onboarding/model";

export type State = {
  prefs: Prefs;
  profile: Profile | null; // null = no interview done yet (empty state)
  template: TemplateId;
  transcript: TranscriptLine[];
  /** Last live ElevenLabs conversation whose profile hasn't been extracted yet (lets the user retry). */
  pendingConversationId: string | null;
  /** Transcript of the last talk whose extraction failed on every AI provider: kept so the user's words aren't lost. */
  pendingTranscript: TranscriptLine[] | null;
  /** Jobs module (demo data). */
  savedJobs: string[];
  applications: JobApplication[];
  employerJobs: JobListing[];
  jobPrefs: JobPrefs;
  findWorkPrefs: FindWorkPrefs;
  jobReports: JobReport[];
  /** "Tell Vox" update waiting for extraction or review. The profile is untouched until the user confirms. */
  profileUpdate: PendingUpdate | null;
  /** Snapshot taken right before the last confirmed update, for one-step undo. */
  profileUndo: ProfileUndo | null;
  /** Resume language switcher. Translations are kept apart from `profile`, which is never overwritten by them. */
  resumeLang: ResumeLang;
  resumeTranslations: Partial<Record<TargetLang, TranslationCache>>;
  /** Phase 2 guided worker onboarding draft (stored inside workspace JSON; zero DB migration). */
  workerOnboarding: WorkerOnboardingDraft | null;
};

export const DEFAULT: State = {
  prefs: { name: "", language: "en", goal: "", onboarded: false },
  profile: null,
  template: "modern",
  transcript: [],
  pendingConversationId: null,
  pendingTranscript: null,
  savedJobs: [],
  applications: [],
  employerJobs: [],
  jobPrefs: { location: "", employment_type: "" },
  findWorkPrefs: {},
  jobReports: [],
  profileUpdate: null,
  profileUndo: null,
  resumeLang: "original",
  resumeTranslations: {},
  workerOnboarding: null,
};

/** The browser-only store used before accounts existed. Read once, to offer migration; never written. */
export const LEGACY_KEY = "voxcareer:v1";

const WORKSPACE_KEYS = ["pendingConversationId", "pendingTranscript", "savedJobs", "applications", "employerJobs", "jobPrefs", "findWorkPrefs", "jobReports", "profileUpdate", "profileUndo", "workerOnboarding"] as const;
type WorkspaceKey = (typeof WORKSPACE_KEYS)[number];

/** Columns of public.profiles that the client writes (user_id, version and timestamps are not in here). */
export type ProfileRow = {
  prefs: Prefs;
  profile: Profile | null;
  template: TemplateId;
  transcript: TranscriptLine[];
  resume_lang: ResumeLang;
  resume_translations: State["resumeTranslations"];
  workspace: Partial<Pick<State, WorkspaceKey>>;
};

export function toRow(s: State): ProfileRow {
  return {
    prefs: s.prefs,
    profile: s.profile,
    template: s.template,
    transcript: s.transcript,
    resume_lang: s.resumeLang,
    resume_translations: s.resumeTranslations,
    workspace: Object.fromEntries(WORKSPACE_KEYS.map((k) => [k, s[k]])),
  };
}

/** Row → state. Missing or older fields fall back to defaults, so a row written by an older build still loads. */
export function fromRow(r: Partial<ProfileRow> | null | undefined): State {
  const ws = (r?.workspace ?? {}) as Partial<State>;
  return normalize({
    ...DEFAULT,
    ...Object.fromEntries(WORKSPACE_KEYS.filter((k) => ws[k] !== undefined).map((k) => [k, ws[k]])),
    prefs: { ...DEFAULT.prefs, ...(r?.prefs ?? {}) },
    profile: r?.profile ?? null,
    template: r?.template ?? DEFAULT.template,
    transcript: r?.transcript ?? [],
    resumeLang: r?.resume_lang ?? DEFAULT.resumeLang,
    resumeTranslations: r?.resume_translations ?? {},
  });
}

/** Fills sections added after a profile was saved (older data). */
export function normalize(s: State): State {
  return { ...s, profile: s.profile && { ...s.profile, ...Object.fromEntries(LIST_SECTIONS.map((k) => [k, s.profile![k] ?? []])) } };
}

/** Deep equality that ignores key order (Postgres jsonb stores object keys in its own order). */
export function sameData(a: unknown, b: unknown): boolean {
  const canon = (x: unknown): unknown => Array.isArray(x) ? x.map(canon)
    : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon((x as Record<string, unknown>)[k])])) : x;
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b));
}

/** Parses the legacy browser copy. null = nothing there, unreadable, or nothing worth moving. */
export function readLegacy(raw: string | null): State | null {
  if (!raw) return null;
  try {
    const s = normalize({ ...DEFAULT, ...JSON.parse(raw) } as State);
    return hasData(s) ? s : null;
  } catch {
    return null;
  }
}

/** Anything the user would miss: a profile, a transcript, job activity or finished onboarding. */
export function hasData(s: State): boolean {
  return !!s.profile || s.transcript.length > 0 || !!s.pendingTranscript?.length || s.applications.length > 0
    || s.savedJobs.length > 0 || s.employerJobs.length > 0 || Object.keys(s.resumeTranslations).length > 0 || s.prefs.onboarded;
}

/** One line per copy, so the user can tell the browser copy and the account copy apart before choosing. */
export function summarize(s: State): string {
  const parts: string[] = [];
  if (s.profile) {
    const items = LIST_SECTIONS.reduce((n, k) => n + (s.profile![k] as unknown[]).length, 0);
    parts.push(`profile${s.profile.personal.name ? ` for ${s.profile.personal.name}` : ""} with ${items} item${items === 1 ? "" : "s"}`);
  }
  if (s.transcript.length) parts.push(`interview transcript (${s.transcript.length} lines)`);
  const langs = Object.keys(s.resumeTranslations).length;
  if (langs) parts.push(`${langs} resume translation${langs === 1 ? "" : "s"}`);
  if (s.applications.length) parts.push(`${s.applications.length} application${s.applications.length === 1 ? "" : "s"}`);
  if (s.savedJobs.length) parts.push(`${s.savedJobs.length} saved job${s.savedJobs.length === 1 ? "" : "s"}`);
  return parts.length ? parts.join(", ") : s.prefs.onboarded ? "your onboarding choices" : "nothing yet";
}

/**
 * Where to go after logging in. Only same-site paths: "/x" yes; "//evil.com", "/\evil.com", "https://…" no
 * (open-redirect guard). Auth pages bounce to the dashboard so a login never loops.
 */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\u0000-\u001f]/.test(next)) return fallback;
  if (/^\/(login|register)(\/|\?|$)/.test(next)) return fallback;
  return next;
}

/** Default post-login destination derived strictly from the server-verified role. */
export function defaultRouteForRole(role: string | undefined): string {
  if (role === "worker") return "/worker/dashboard";
  if (role === "employer") return "/company/dashboard";
  return "/dashboard"; // admin or legacy account without an explicit marketplace role
}

/** Pages anyone can open. Everything else needs a signed-in user (see src/proxy.ts). */
export function isPublicPath(path: string): boolean {
  return path === "/" || /^\/(login|register(\/(worker|company))?)$/.test(path);
}

/** Clearing the current interview session: the live transcript and any pending extraction go; the profile and history stay. */
export function clearSession(): Partial<State> {
  return { transcript: [], pendingConversationId: null, pendingTranscript: null, profileUpdate: null };
}
