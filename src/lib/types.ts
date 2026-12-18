/**
 * Supporting evidence for an AI-extracted fact. The item's own fields are its `value`.
 * - explicitly_stated: the user said it in so many words
 * - inferred: derived from what the user said (e.g. a headline)
 * - unconfirmed: unclear, partial, or the quote couldn't be found in the transcript
 */
export type EvidenceStatus = "explicitly_stated" | "inferred" | "unconfirmed";
export type Evidence = { source_quote: string; evidence_status: EvidenceStatus; confidence: number };

/** Every extracted item carries `confirmed`: false = AI-extracted, not yet reviewed by the user. */
export type Confirmable = { id: string; confirmed: boolean; evidence?: Evidence };

export type Personal = {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  confirmed: boolean;
  evidence?: Partial<Record<"name" | "headline" | "summary", Evidence>>;
};

export type Education = Confirmable & { school: string; degree: string; period: string; detail: string };
export type Experience = Confirmable & { role: string; company: string; period: string; bullets: string[] };
export type Project = Confirmable & { name: string; description: string; tech: string };
export type Skill = Confirmable & { name: string; level: number; kind?: "technical" | "soft" }; // level 1–5, 0 = not rated
export type Achievement = Confirmable & { title: string; detail: string };
export type Certification = Confirmable & { name: string; issuer: string; year: string };
export type Interest = Confirmable & { title: string };

export type Profile = {
  /** "live" = extracted from a real ElevenLabs transcript; "demo" = built-in sample data. */
  source?: "live" | "demo";
  personal: Personal;
  education: Education[];
  experience: Experience[];
  projects: Project[];
  skills: Skill[];
  achievements: Achievement[];
  certifications: Certification[];
  interests: Interest[];
};

export type ListSection = Exclude<keyof Profile, "personal" | "source">;
export const LIST_SECTIONS: ListSection[] = ["education", "experience", "projects", "skills", "achievements", "certifications", "interests"];

export type Prefs = {
  name: string;
  language: string; // language code, e.g. "en"
  goal: string; // goal id
  onboarded: boolean;
};

export type TemplateId = "classic" | "modern" | "minimal";
