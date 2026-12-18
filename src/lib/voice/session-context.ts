// Validated ElevenLabs session context. Sent as dynamic variables in conversation_initiation_client_data
// (SDK `dynamicVariables`). The agent reads them as {{profile_session_mode}}, {{profile_update_focus}},
// {{session_first_message}} and {{job_search_known}}; see agent/ELEVENLABS-SETUP.md for the agent setup.
// No keys or tokens ever go in here. Full/update modes send only fixed, allow-listed strings; job-search
// mode adds a short cleaned summary of the candidate's own saved job preferences and confirmed skills.
import { isFocus, type Focus } from "../../features/profile-update/fields";

export type SessionMode = "full" | "update" | "job_search";
/** What the candidate already recorded, so Vox doesn't ask again. Never names, phone or email. */
export type JobKnown = {
  category?: string;
  location?: string;
  employment_type?: string;
  min_monthly_salary?: number;
  availability?: string;
  confirmed_skills?: string[];
};
export type SessionContext = { mode: SessionMode; focus?: Focus; known?: JobKnown };

export const FIRST_MESSAGE: Record<SessionMode, string> = {
  full: "Welcome to VOXCAREER! Let's discover your skills and build your professional profile.",
  update: "Welcome back! What would you like to add or update in your profile today?",
  job_search: "Hello! I'm Vox. I can help you find work. What kind of work are you looking for?",
};

/** Agent-facing focus words (plain English the prompt can use directly). */
const FOCUS_FOR_AGENT: Record<Focus, string> = {
  skill: "skill", experience: "work_experience", project: "project", achievement: "achievement",
  certification: "certification", correction: "correction", interests: "career_interests_and_job_preferences",
};

// Strip anything that could read as template syntax or a new instruction line; cap lengths.
const clean = (s: string, max = 60) => s.replace(/[{}\[\]<>|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** "location: Hyderabad; work type: full-time; confirmed skills: House wiring" or "none". */
export function knownSummary(k?: JobKnown): string {
  if (!k) return "none";
  const parts = [
    k.category && `work wanted: ${clean(k.category)}`,
    k.location && `location: ${clean(k.location)}`,
    k.employment_type && `work type: ${clean(k.employment_type, 20)}`,
    k.min_monthly_salary && Number.isFinite(k.min_monthly_salary) && `expected pay: at least ${Math.round(k.min_monthly_salary)} rupees a month`,
    k.availability && `available: ${clean(k.availability)}`,
    k.confirmed_skills?.length && `confirmed skills: ${k.confirmed_skills.slice(0, 15).map((s) => clean(s, 40)).filter(Boolean).join(", ")}`,
  ].filter(Boolean);
  return parts.length ? parts.join("; ").slice(0, 600) : "none";
}

/** Anything missing or invalid falls back to a full interview with no focus. */
export function sessionVariables(ctx?: Partial<SessionContext> | null) {
  const mode: SessionMode = ctx?.mode === "update" && isFocus(ctx.focus) ? "update" : ctx?.mode === "job_search" ? "job_search" : "full";
  return {
    profile_session_mode: mode,
    profile_update_focus: mode === "update" ? FOCUS_FOR_AGENT[ctx!.focus as Focus] : "none",
    session_first_message: FIRST_MESSAGE[mode],
    job_search_known: mode === "job_search" ? knownSummary(ctx?.known) : "none",
  };
}

/** What the interview page sends: a saved profile means an incremental update, otherwise a full interview. */
export const contextFor = (hasProfile: boolean, focus: Focus): SessionContext => (hasProfile ? { mode: "update", focus } : { mode: "full" });
