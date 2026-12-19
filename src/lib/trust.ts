// Pure trust, verification, completeness, and readable label helpers (no React, no server imports).
// Profile completeness and user confirmation are NEVER treated as proof of skill verification.
import type { Profile } from "./types";

export const SKILL_EVIDENCE_LEVELS = [
  "self_reported",
  "portfolio_supported",
  "employer_endorsed",
  "formally_certified",
  "independently_assessed",
] as const;
export type SkillEvidenceLevel = (typeof SKILL_EVIDENCE_LEVELS)[number];

export const SKILL_EVIDENCE_LABELS: Record<SkillEvidenceLevel, string> = {
  self_reported: "Self-reported",
  portfolio_supported: "Portfolio-supported",
  employer_endorsed: "Employer-endorsed",
  formally_certified: "Formally certified",
  independently_assessed: "Independently assessed",
};

export const VERIFICATION_STATUSES = ["not_verified", "pending", "verified"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  not_verified: "Not verified",
  pending: "Verification pending",
  verified: "Verified",
};

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  te: "Telugu",
  ta: "Tamil",
  es: "Spanish",
  fr: "French",
  ar: "Arabic",
  pt: "Portuguese",
  de: "German",
  ja: "Japanese",
  ur: "Urdu",
  kn: "Kannada",
  mr: "Marathi",
};

/** Converts language codes like "en" into human-readable names like "English". */
export function formatLanguageName(code: string): string {
  const clean = code.trim();
  return LANGUAGE_NAMES[clean.toLowerCase()] ?? clean;
}

const TRAVEL_LABELS: Record<string, string> = {
  nearby: "Nearby (under 5 km)",
  city: "Across city",
  district: "Nearby towns",
  relocate: "Open to relocating",
};

export function formatTravelPref(pref: string): string {
  return TRAVEL_LABELS[pref] ?? pref;
}

/**
 * Percentage of core profile fields filled out (0–100).
 * Independent of whether items are confirmed or externally verified.
 */
export function profileCompleteness(p: Profile | null): number {
  if (!p) return 0;
  const checks = [
    p.personal.name.trim().length > 0,
    p.personal.headline.trim().length > 0,
    p.personal.location.trim().length > 0,
    p.personal.summary.trim().length > 0,
    p.skills.length > 0,
    p.experience.length > 0,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

/**
 * Overall external verification status of a profile.
 * Never returns "verified" from completion or self-confirmation alone.
 */
export function verificationStatusFor(p: Profile | null): VerificationStatus {
  if (!p) return "not_verified";
  // No external employer/certifier verification backend exists yet.
  return "not_verified";
}

/**
 * Skill evidence level. Always truthful: self-reported/demo entries never claim
 * employer endorsement, formal certification, or independent assessment.
 */
export function skillEvidenceFor(_skillName: string, p: Profile | null): SkillEvidenceLevel {
  void _skillName;
  void p;
  return "self_reported";
}
