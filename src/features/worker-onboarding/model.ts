// Pure, framework-free data model and deterministic helpers for Phase 2 guided worker onboarding.
import { z } from "zod";
import { formatLanguageName, formatTravelPref } from "../../lib/trust";
import type { Profile } from "@/lib/types";
import type { TranscriptLine } from "@/lib/voice/types";
import type { EntryLang, OccupationId } from "@/features/worker-entry/translations";

export const EXPERIENCE_BANDS = ["0-1", "1-3", "3-5", "5-10", "10+"] as const;
export type ExperienceBand = (typeof EXPERIENCE_BANDS)[number];

export const TRAVEL_PREFS = ["nearby", "city", "district", "relocate"] as const;
export type TravelPref = (typeof TRAVEL_PREFS)[number];

export const WORK_TYPES = ["full_time", "part_time", "daily_wage", "contract", "self_employed"] as const;
export type WorkType = (typeof WORK_TYPES)[number];

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB pre-compression limit
export const MAX_PHOTO_STORED_CHARS = 180_000; // ~135 KB data URL cap so cloud JSON stays well under MAX_ROW_BYTES
export const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type WorkPhoto = {
  id: string;
  name: string;
  type: (typeof ALLOWED_PHOTO_TYPES)[number];
  size: number;
  dataUrl: string;
  consent: true;
  addedAt: string;
};

export type WorkerOnboardingDraft = {
  lang: EntryLang;
  step: number;
  name: string;
  occupation: OccupationId | "";
  occupationCustom: string;
  skills: string[];
  experienceYears: ExperienceBand | "";
  tasks: string[];
  tools: string[];
  previousWork: string;
  photos: WorkPhoto[];
  location: string;
  travelPref: TravelPref | "";
  workTypes: WorkType[];
  languagesSpoken: string[];
  certifications: string;
  updatedAt: string;
  completedAt?: string;
};

export const WORKER_STEP_COUNT = 12; // 0..11 questions, 12 = review & confirm

export function emptyWorkerDraft(lang: EntryLang = "en"): WorkerOnboardingDraft {
  return {
    lang,
    step: 0,
    name: "",
    occupation: "",
    occupationCustom: "",
    skills: [],
    experienceYears: "",
    tasks: [],
    tools: [],
    previousWork: "",
    photos: [],
    location: "",
    travelPref: "",
    workTypes: [],
    languagesSpoken: [lang],
    certifications: "",
    updatedAt: new Date().toISOString(),
  };
}

export const WorkerOnboardingSchema = z.object({
  lang: z.enum(["en", "te", "hi"]),
  step: z.number().int().min(0).max(WORKER_STEP_COUNT),
  name: z.string().max(80),
  occupation: z.enum(["mechanic", "electrician", "plumber", "carpenter", "welder", "painter", "driver", "tailor", ""]),
  occupationCustom: z.string().max(120),
  skills: z.array(z.string().trim().min(1).max(80)).max(30),
  experienceYears: z.enum(["0-1", "1-3", "3-5", "5-10", "10+", ""]),
  tasks: z.array(z.string().trim().min(1).max(120)).max(30),
  tools: z.array(z.string().trim().min(1).max(80)).max(30),
  previousWork: z.string().max(500),
  photos: z.array(z.object({
    id: z.string().max(64),
    name: z.string().max(120),
    type: z.enum(ALLOWED_PHOTO_TYPES),
    size: z.number().int().min(1).max(MAX_PHOTO_INPUT_BYTES),
    dataUrl: z.string().max(MAX_PHOTO_STORED_CHARS),
    consent: z.literal(true),
    addedAt: z.string().max(40),
  })).max(MAX_PHOTOS),
  location: z.string().max(120),
  travelPref: z.enum(["nearby", "city", "district", "relocate", ""]),
  workTypes: z.array(z.enum(WORK_TYPES)).max(WORK_TYPES.length),
  languagesSpoken: z.array(z.string().trim().min(1).max(40)).max(15),
  certifications: z.string().max(400),
  updatedAt: z.string().max(40),
  completedAt: z.string().max(40).optional(),
});

export function validatePhotoMeta(file: { type: string; size: number }, existingCount: number): string | null {
  if (existingCount >= MAX_PHOTOS) return `You can add up to ${MAX_PHOTOS} photos.`;
  if (!ALLOWED_PHOTO_TYPES.includes(file.type as (typeof ALLOWED_PHOTO_TYPES)[number])) {
    return "Use a JPG, PNG, or WebP photo.";
  }
  if (file.size <= 0 || file.size > MAX_PHOTO_INPUT_BYTES) {
    return "Photo must be smaller than 5 MB.";
  }
  return null;
}

export function occupationLabel(draft: Pick<WorkerOnboardingDraft, "occupation" | "occupationCustom">): string {
  const names: Record<OccupationId, string> = {
    mechanic: "Motorcycle / Auto Mechanic",
    electrician: "Electrician",
    plumber: "Plumber",
    carpenter: "Carpenter",
    welder: "Welder",
    painter: "Painter",
    driver: "Driver",
    tailor: "Tailor",
  };
  return draft.occupationCustom.trim() || (draft.occupation ? names[draft.occupation] : "");
}

/** Converts worker answers into verbatim USER transcript lines for AI extraction (never invents facts). */
export function buildWorkerTranscript(draft: WorkerOnboardingDraft): TranscriptLine[] {
  const lines: TranscriptLine[] = [];
  const push = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    lines.push({ id: `w-${lines.length + 1}`, speaker: "user", text: clean, at: lines.length * 1000 });
  };
  if (draft.name.trim()) push(`My name is ${draft.name.trim()}.`);
  const occ = occupationLabel(draft);
  if (occ) push(`My trade / occupation is ${occ}.`);
  if (draft.experienceYears) push(`I have ${draft.experienceYears} years of hands-on experience.`);
  if (draft.skills.length) push(`My skills are: ${draft.skills.join(", ")}.`);
  if (draft.tasks.length) push(`Tasks I can do: ${draft.tasks.join(", ")}.`);
  if (draft.tools.length) push(`Tools and equipment I use: ${draft.tools.join(", ")}.`);
  if (draft.previousWork.trim()) push(`Previous work: ${draft.previousWork.trim()}.`);
  if (draft.location.trim()) push(`Preferred work location: ${draft.location.trim()}.`);
  if (draft.travelPref) push(`Travel preference: ${formatTravelPref(draft.travelPref)}.`);
  if (draft.workTypes.length) push(`Preferred work types: ${draft.workTypes.map((w) => w.replace("_", " ")).join(", ")}.`);
  if (draft.languagesSpoken.length) push(`Languages spoken: ${draft.languagesSpoken.map(formatLanguageName).join(", ")}.`);
  if (draft.certifications.trim()) push(`Self-reported qualifications or certificates: ${draft.certifications.trim()}.`);
  return lines;
}

/**
 * Deterministic, zero-hallucination Profile built strictly from the worker's own answers.
 * Every item starts `confirmed: false` until the worker explicitly reviews and confirms.
 * Certifications are NEVER invented; skills are clearly labelled self-reported via evidence notes.
 */
export function buildDeterministicWorkerProfile(
  draft: WorkerOnboardingDraft,
  source: "live" | "demo" = "demo",
): Profile {
  const occ = occupationLabel(draft);
  const expText = draft.experienceYears ? `${draft.experienceYears} years experience` : "";
  const summaryParts = [
    occ && `${occ}${expText ? ` (${expText})` : ""}.`,
    draft.tasks.length ? `Tasks: ${draft.tasks.join(", ")}.` : "",
    draft.tools.length ? `Tools: ${draft.tools.join(", ")}.` : "",
    draft.workTypes.length ? `Work types: ${draft.workTypes.map((w) => w.replace("_", " ")).join(", ")}.` : "",
    draft.travelPref ? `Travel: ${formatTravelPref(draft.travelPref)}.` : "",
    draft.languagesSpoken.length ? `Languages: ${draft.languagesSpoken.map(formatLanguageName).join(", ")}.` : "",
  ].filter(Boolean);

  const uniqueSkills = Array.from(new Set(draft.skills.map((s) => s.trim()).filter(Boolean)));
  const uniqueTasks = Array.from(new Set(draft.tasks.map((t) => t.trim()).filter(Boolean)));
  const certs = draft.certifications
    .split(/[\n,]+/)
    .map((c) => c.trim())
    .filter(Boolean);

  return {
    source,
    personal: {
      name: draft.name.trim(),
      headline: [occ, expText].filter(Boolean).join(" · "),
      email: "",
      phone: "",
      location: draft.location.trim(),
      summary: summaryParts.join(" "),
      confirmed: false,
      evidence: {
        ...(draft.name.trim() ? { name: { source_quote: draft.name.trim(), evidence_status: "explicitly_stated", confidence: 1 } } : {}),
        ...(occ ? { headline: { source_quote: occ, evidence_status: "inferred", confidence: 0.9 } } : {}),
      },
    },
    education: [],
    experience:
      draft.previousWork.trim() || occ || uniqueTasks.length
        ? [
            {
              id: "worker-exp-1",
              role: occ || "Skilled Worker",
              company: draft.previousWork.trim() || "Self-reported experience",
              period: expText || "",
              bullets: [
                ...uniqueTasks,
                ...(draft.tools.length ? [`Tools used: ${draft.tools.join(", ")}`] : []),
              ],
              confirmed: false,
              evidence: {
                source_quote: draft.previousWork.trim() || occ || uniqueTasks.join(", "),
                evidence_status: "explicitly_stated",
                confidence: 1,
              },
            },
          ]
        : [],
    projects: draft.photos.map((photo, idx) => ({
      id: `worker-photo-${idx + 1}`,
      name: `Work sample ${idx + 1}`,
      description: `Self-reported work sample photo (${photo.name}). Not proof of qualification.`,
      tech: occ,
      confirmed: false,
    })),
    skills: uniqueSkills.map((name, idx) => ({
      id: `worker-skill-${idx + 1}`,
      name,
      level: 0, // unrated until worker or assessment rates it
      kind: "technical" as const,
      confirmed: false,
      evidence: {
        source_quote: `${name} (self-reported)`,
        evidence_status: "explicitly_stated",
        confidence: 1,
      },
    })),
    achievements: [],
    certifications: certs.map((name, idx) => ({
      id: `worker-cert-${idx + 1}`,
      name,
      issuer: "Self-reported (not verified)",
      year: "",
      confirmed: false,
      evidence: {
        source_quote: name,
        evidence_status: "explicitly_stated",
        confidence: 1,
      },
    })),
    interests: draft.workTypes.map((wt, idx) => ({
      id: `worker-pref-${idx + 1}`,
      title: wt.replace("_", " "),
      confirmed: false,
    })),
  };
}

/** Ensures all generated items are explicitly confirmed before saving (only called after consent). */
export function confirmWorkerProfile(profile: Profile): Profile {
  const next = structuredClone(profile);
  next.personal.confirmed = true;
  next.experience.forEach((i) => (i.confirmed = true));
  next.education.forEach((i) => (i.confirmed = true));
  next.projects.forEach((i) => (i.confirmed = true));
  next.skills.forEach((i) => (i.confirmed = true));
  next.achievements.forEach((i) => (i.confirmed = true));
  next.certifications.forEach((i) => (i.confirmed = true));
  next.interests.forEach((i) => (i.confirmed = true));
  return next;
}

/** Suggested skills, tasks, and tools by trade (plain language, worker chooses what actually applies). */
export const TRADE_SUGGESTIONS: Record<
  OccupationId,
  { skills: string[]; tasks: string[]; tools: string[] }
> = {
  mechanic: {
    skills: ["Engine servicing", "Brake repair", "Clutch & gear work", "Electrical fault check", "Tyre & puncture"],
    tasks: ["Oil & filter change", "Chain & sprocket adjustment", "Carburetor / injector tuning", "Battery check & wiring"],
    tools: ["Spanner set", "Socket wrench", "Multimeter", "Air compressor", "Jack & stand"],
  },
  electrician: {
    skills: ["House wiring", "Switchboard fitting", "Fault finding", "Inverter & UPS setup", "Motor repair"],
    tasks: ["MCB & DB installation", "Fan, light & AC point wiring", "Earthing check", "Short-circuit repair"],
    tools: ["Tester & multimeter", "Wire stripper", "Insulated pliers", "Drill machine", "Crimping tool"],
  },
  plumber: {
    skills: ["Pipe fitting", "Leak repair", "Bathroom fitting", "Motor & tank setup", "Drain clearing"],
    tasks: ["CPVC / UPVC pipe work", "Tap, shower & sink install", "Water tank connection", "Seepage repair"],
    tools: ["Pipe wrench", "Pipe cutter", "Teflon tape", "Plumber torch", "Level tool"],
  },
  carpenter: {
    skills: ["Furniture making", "Door & window fitting", "Laminate & ply work", "Wood repair", "Modular kitchen"],
    tasks: ["Cutting & joining wood", "Hinges & lock fitting", "Wardrobe assembly", "Polishing & sanding"],
    tools: ["Hand saw / circular saw", "Hammer & chisel", "Drill & screwdriver", "Measuring tape", "Wood plane"],
  },
  welder: {
    skills: ["Arc welding", "MIG welding", "Gate & grill work", "Sheet metal cutting", "Frame fabrication"],
    tasks: ["Steel gate fabrication", "Window grill welding", "Pipe welding", "Grinding & finishing"],
    tools: ["Welding machine", "Angle grinder", "Welding mask & gloves", "Measuring tape", "Clamps"],
  },
  painter: {
    skills: ["Interior painting", "Exterior painting", "Wall putty & primer", "Texture & polish", "Waterproofing"],
    tasks: ["Surface scraping & sanding", "Two-coat emulsion finish", "Wood & metal enamel", "Color mixing"],
    tools: ["Rollers & brushes", "Putty knife", "Sanding blocks", "Spray gun", "Ladder"],
  },
  driver: {
    skills: ["Two-wheeler delivery", "Auto / cab driving", "Light commercial vehicle", "Heavy vehicle", "Route navigation"],
    tasks: ["City passenger trips", "Goods pickup & drop", "Basic vehicle check", "Safe night driving"],
    tools: ["Valid license (self-reported)", "Smartphone maps", "Dash / safety kit", "Logbook"],
  },
  tailor: {
    skills: ["Men's stitching", "Women's stitching", "Blouse & saree work", "Alterations", "Industrial machine"],
    tasks: ["Taking measurements", "Fabric cutting", "Zip & button repair", "Bulk garment stitching"],
    tools: ["Sewing machine", "Scissors", "Measuring tape", "Steam iron", "Overlock machine"],
  },
};

export const WORK_LOCATION_SUGGESTIONS = ["Hyderabad", "Vijayawada", "Visakhapatnam", "Bengaluru", "Chennai", "Mumbai", "Delhi NCR", "Pune"];
export const LANGUAGE_OPTIONS = [
  { code: "te", label: "Telugu (తెలుగు)" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "en", label: "English" },
  { code: "ta", label: "Tamil (தமிழ்)" },
  { code: "ur", label: "Urdu (اردو)" },
  { code: "kn", label: "Kannada (ಕನ್ನಡ)" },
  { code: "mr", label: "Marathi (मराठी)" },
];
