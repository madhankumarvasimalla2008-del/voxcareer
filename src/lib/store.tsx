"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { DEMO_PROFILE } from "./demo-data";
import { saveState } from "./persist";
import { LIST_SECTIONS, type Prefs, type Profile, type TemplateId } from "./types";
import type { TranscriptLine } from "./voice/types";
import type { FindWorkPrefs, JobApplication, JobListing, JobPrefs, JobReport } from "@/features/jobs/types";
import type { PendingUpdate, ProfileUndo } from "@/features/profile-update/merge";
import type { ResumeLang, TargetLang, TranslationCache } from "@/features/resume-i18n/translate";

type State = {
  prefs: Prefs;
  profile: Profile | null; // null = no interview done yet (empty state)
  template: TemplateId;
  transcript: TranscriptLine[];
  /** Last live ElevenLabs conversation whose profile hasn't been extracted yet (lets the user retry). */
  pendingConversationId: string | null;
  /** Transcript of the last talk whose extraction failed on every AI provider: kept so the user's words aren't lost. */
  pendingTranscript: TranscriptLine[] | null;
  /** Jobs module (demo, stored on this device only). */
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
};

const DEFAULT: State = {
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
};

const KEY = "voxcareer:v1";

type Ctx = State & {
  hydrated: boolean;
  update: (patch: Partial<State> | ((s: State) => Partial<State>)) => void;
  loadDemo: () => void;
  reset: () => void;
};

const CareerContext = createContext<Ctx | null>(null);

// ponytail: localStorage persistence, swap for a DB-backed /api/profile when accounts exist.
export function CareerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(DEFAULT);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // Hydrating from localStorage (external) after mount keeps SSR markup stable.
      if (raw) {
        const saved = { ...DEFAULT, ...JSON.parse(raw) } as State;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setState({ ...saved, profile: saved.profile && normalizeProfile(saved.profile) });
      }
    } catch {
      /* corrupted storage: start fresh */
    }
    setHydrated(true);
  }, []);

  // A failed write (storage full or disabled) must not crash the app: keep the in-memory state and warn once.
  const saveFailed = useRef(false);
  useEffect(() => {
    if (!hydrated) return;
    const ok = saveState(localStorage, KEY, state);
    if (!ok && !saveFailed.current) toast.error("Couldn't save on this device", { description: "Your browser's storage is full or turned off. Your latest changes are kept until you close this tab." });
    saveFailed.current = !ok;
  }, [state, hydrated]);

  const update: Ctx["update"] = (patch) =>
    setState((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) }));

  return (
    <CareerContext.Provider
      value={{
        ...state,
        hydrated,
        update,
        loadDemo: () =>
          update((s) => ({
            profile: structuredClone(DEMO_PROFILE), // carries source: "demo"
            prefs: { ...s.prefs, name: s.prefs.name || "Aisha", onboarded: true },
          })),
        reset: () => setState(DEFAULT),
      }}
    >
      {children}
    </CareerContext.Provider>
  );
}

export function useCareer() {
  const ctx = useContext(CareerContext);
  if (!ctx) throw new Error("useCareer must be used inside <CareerProvider>");
  return ctx;
}

/** Fills sections added after a profile was saved (older localStorage data). */
function normalizeProfile(p: Profile): Profile {
  return { ...p, ...Object.fromEntries(LIST_SECTIONS.map((k) => [k, p[k] ?? []])) };
}

/** Personal info plus every list item. */
export function allItems(p: Profile) {
  return [p.personal, ...LIST_SECTIONS.flatMap((k) => p[k] as { confirmed: boolean }[])];
}

/** Share of items the user has confirmed, 0–100. */
export function completion(p: Profile | null) {
  if (!p) return 0;
  const items = allItems(p);
  return Math.round((items.filter((i) => i.confirmed).length / items.length) * 100);
}
