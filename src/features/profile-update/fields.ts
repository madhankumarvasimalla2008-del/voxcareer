// Shared by server (extraction) and client (merge): which text fields a correction may change.
import type { ListSection } from "@/lib/types";

export type Target = ListSection | "personal";

export const EDITABLE: Record<Target, string[]> = {
  personal: ["name", "headline", "summary", "location", "email", "phone"],
  skills: ["name"],
  experience: ["role", "company", "period"],
  education: ["degree", "school", "period", "detail"],
  projects: ["name", "description", "tech"],
  achievements: ["title", "detail"],
  certifications: ["name", "issuer", "year"],
  interests: ["title"],
};

export const FOCUS = [
  { id: "skill", label: "A new skill" },
  { id: "experience", label: "Work experience" },
  { id: "project", label: "A project" },
  { id: "achievement", label: "An achievement" },
  { id: "certification", label: "A certificate" },
  { id: "correction", label: "Fix something" },
  { id: "interests", label: "Interests & job wishes" },
] as const;
export type Focus = (typeof FOCUS)[number]["id"];
export const isFocus = (f: unknown): f is Focus => FOCUS.some((x) => x.id === f);

/** What the client tells the server about existing items, so corrections can point at one. Labels only. */
export type ExistingRef = { id: string; section: Target; label: string };

/** Server → client: one requested change to an existing item. */
export type Correction = {
  target_id: string;
  section: Target;
  field: string;
  new_value: string;
  evidence: { source_quote: string; evidence_status: "explicitly_stated" | "inferred" | "unconfirmed"; confidence: number };
};
