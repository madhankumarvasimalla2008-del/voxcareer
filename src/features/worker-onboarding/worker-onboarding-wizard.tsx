"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  FlaskConical,
  Loader2,
  Mic,
  MicOff,
  Pencil,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Eyebrow } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { OccupationIllustration } from "@/features/worker-entry/occupation-illustrations";
import { ENTRY_COPY, ENTRY_LANGS, resolveEntryLang, type EntryLang, type OccupationId } from "@/features/worker-entry/translations";
import { formatLanguageName } from "@/lib/trust";
import { useCareer } from "@/lib/store";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  ALLOWED_PHOTO_TYPES,
  buildDeterministicWorkerProfile,
  confirmWorkerProfile,
  emptyWorkerDraft,
  EXPERIENCE_BANDS,
  LANGUAGE_OPTIONS,
  MAX_PHOTO_STORED_CHARS,
  MAX_PHOTOS,
  occupationLabel,
  TRADE_SUGGESTIONS,
  TRAVEL_PREFS,
  validatePhotoMeta,
  WORK_LOCATION_SUGGESTIONS,
  WORK_TYPES,
  WORKER_STEP_COUNT,
  type ExperienceBand,
  type TravelPref,
  type WorkerOnboardingDraft,
  type WorkPhoto,
  type WorkType,
} from "./model";
import { compressPhotoToDataUrl, useReadQuestion, useSpeechInput } from "./speech-helpers";
import { ONBOARDING_COPY } from "./translations";

const OCCUPATIONS: OccupationId[] = [
  "mechanic",
  "electrician",
  "plumber",
  "carpenter",
  "welder",
  "painter",
  "driver",
  "tailor",
];

const isOccupation = (v: string | null): v is OccupationId => !!v && OCCUPATIONS.includes(v as OccupationId);

export function WorkerOnboardingWizard() {
  const { hydrated, workerOnboarding, prefs, isGuest, update } = useCareer();
  const params = useSearchParams();
  if (!hydrated) return <PageSkeleton />;
  return (
    <WizardInner
      initialDraft={workerOnboarding}
      defaultLang={resolveEntryLang(params.get("lang") ?? prefs.language)}
      paramTrade={isOccupation(params.get("trade")) ? (params.get("trade") as OccupationId) : null}
      paramSkill={params.get("skill")?.trim() || null}
      paramLocation={params.get("location")?.trim() || null}
      isGuest={isGuest}
      saveDraft={(d) => update({ workerOnboarding: d, prefs: { ...prefs, language: d.lang } })}
      saveConfirmedProfile={(profile, draft) =>
        update({
          profile,
          workerOnboarding: { ...draft, completedAt: new Date().toISOString() },
          prefs: {
            ...prefs,
            name: draft.name.trim() || prefs.name,
            language: draft.lang,
            onboarded: true,
          },
        })
      }
    />
  );
}

type InnerProps = {
  initialDraft: WorkerOnboardingDraft | null;
  defaultLang: EntryLang;
  paramTrade: OccupationId | null;
  paramSkill: string | null;
  paramLocation: string | null;
  isGuest: boolean;
  saveDraft: (d: WorkerOnboardingDraft) => void;
  saveConfirmedProfile: (p: Profile, d: WorkerOnboardingDraft) => void;
};

function WizardInner({
  initialDraft,
  defaultLang,
  paramTrade,
  paramSkill,
  paramLocation,
  isGuest,
  saveDraft,
  saveConfirmedProfile,
}: InnerProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<WorkerOnboardingDraft>(() => {
    const base = initialDraft && !initialDraft.completedAt ? structuredClone(initialDraft) : emptyWorkerDraft(defaultLang);
    if (paramTrade && !base.occupation) base.occupation = paramTrade;
    if (paramSkill && !base.occupationCustom) base.occupationCustom = paramSkill;
    if (paramSkill && !base.skills.includes(paramSkill)) base.skills = [...base.skills, paramSkill];
    if (paramLocation && !base.location) base.location = paramLocation;
    if (defaultLang && (!initialDraft || initialDraft.completedAt)) base.lang = defaultLang;
    return base;
  });

  const [textInput, setTextInput] = useState("");
  const [photoConsent, setPhotoConsent] = useState(draft.photos.length > 0);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ profile: Profile; mode: "ai" | "deterministic" } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const lang = draft.lang;
  const t = ONBOARDING_COPY[lang];
  const tradeNames = ENTRY_COPY[lang].trades;
  const read = useReadQuestion(lang);

  // Auto-persist every draft change (localStorage for guest, Neon workspace JSON for authenticated).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      saveDraft({ ...draft, updatedAt: new Date().toISOString() });
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const patch = (p: Partial<WorkerOnboardingDraft>) => {
    setDraft((prev) => ({ ...prev, ...p, updatedAt: new Date().toISOString() }));
    setConfirmed(false);
  };

  const addChip = (field: "skills" | "tasks" | "tools", raw: string) => {
    const val = raw.trim();
    if (!val) return;
    setDraft((prev) => {
      if (prev[field].some((x) => x.toLowerCase() === val.toLowerCase())) return prev;
      return { ...prev, [field]: [...prev[field], val], updatedAt: new Date().toISOString() };
    });
    setTextInput("");
    setConfirmed(false);
  };

  const removeChip = (field: "skills" | "tasks" | "tools", val: string) => {
    setDraft((prev) => ({ ...prev, [field]: prev[field].filter((x) => x !== val), updatedAt: new Date().toISOString() }));
    setConfirmed(false);
  };

  const toggleChip = (field: "skills" | "tasks" | "tools", val: string) => {
    if (draft[field].includes(val)) removeChip(field, val);
    else addChip(field, val);
  };

  const toggleWorkType = (wt: WorkType) => {
    patch({
      workTypes: draft.workTypes.includes(wt) ? draft.workTypes.filter((x) => x !== wt) : [...draft.workTypes, wt],
    });
  };

  const toggleLanguage = (code: string) => {
    patch({
      languagesSpoken: draft.languagesSpoken.includes(code)
        ? draft.languagesSpoken.filter((x) => x !== code)
        : [...draft.languagesSpoken, code],
    });
  };

  const speech = useSpeechInput(lang, (spoken) => {
    switch (draft.step) {
      case 0:
        patch({ occupationCustom: spoken });
        break;
      case 1:
        addChip("skills", spoken);
        break;
      case 3:
        addChip("tasks", spoken);
        break;
      case 4:
        addChip("tools", spoken);
        break;
      case 5:
        patch({ previousWork: [draft.previousWork.trim(), spoken].filter(Boolean).join(", ") });
        break;
      case 7:
        patch({ location: spoken });
        break;
      case 11:
        patch({ certifications: [draft.certifications.trim(), spoken].filter(Boolean).join(", ") });
        break;
      default:
        setTextInput(spoken);
    }
  });

  const stepMeta = [
    t.steps.occupation,
    t.steps.skills,
    t.steps.experience,
    t.steps.tasks,
    t.steps.tools,
    t.steps.previousWork,
    t.steps.photos,
    t.steps.location,
    t.steps.travel,
    t.steps.workTypes,
    t.steps.languages,
    t.steps.certs,
  ];
  const isReview = draft.step >= WORKER_STEP_COUNT;
  const currentStep = isReview ? null : stepMeta[draft.step];
  const suggestions = draft.occupation ? TRADE_SUGGESTIONS[draft.occupation] : TRADE_SUGGESTIONS.mechanic;

  const goTo = (nextStep: number) => {
    speech.stop();
    read.stop();
    setTextInput("");
    setPhotoError(null);
    patch({ step: Math.max(0, Math.min(WORKER_STEP_COUNT, nextStep)) });
  };

  const saveAndExit = () => {
    speech.stop();
    read.stop();
    saveDraft({ ...draft, updatedAt: new Date().toISOString() });
    toast.success(t.savedToast);
    router.push("/worker");
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!file) return;
    setPhotoError(null);
    if (!photoConsent) {
      setPhotoError(t.photoConsent);
      return;
    }
    const err = validatePhotoMeta(file, draft.photos.length);
    if (err) {
      setPhotoError(err);
      return;
    }
    setPhotoBusy(true);
    try {
      const dataUrl = await compressPhotoToDataUrl(file);
      if (dataUrl.length > MAX_PHOTO_STORED_CHARS) {
        setPhotoError("Photo is too detailed to store. Please choose a smaller image.");
        return;
      }
      const next: WorkPhoto = {
        id: `wp-${Date.now().toString(36)}`,
        name: file.name.slice(0, 100),
        type: "image/jpeg",
        size: file.size,
        dataUrl,
        consent: true,
        addedAt: new Date().toISOString(),
      };
      patch({ photos: [...draft.photos, next] });
    } catch {
      setPhotoError("Could not load this image. Please try another JPG, PNG, or WebP photo.");
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const buildPreview = async () => {
    setGenerating(true);
    setConfirmed(false);
    try {
      const res = await fetch("/api/worker/profile-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft }),
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: Profile; mode: "ai" | "deterministic" };
        if (data?.profile) {
          setPreview({ profile: data.profile, mode: data.mode });
          return;
        }
      }
    } catch {
      // Fallback below
    } finally {
      setGenerating(false);
    }
    // Honest deterministic fallback strictly from worker's own answers.
    setPreview({
      profile: buildDeterministicWorkerProfile(draft, isGuest ? "demo" : "live"),
      mode: "deterministic",
    });
  };

  const confirmAndSave = () => {
    if (!confirmed) return;
    const base = preview?.profile ?? buildDeterministicWorkerProfile(draft, isGuest ? "demo" : "live");
    const finalProfile = confirmWorkerProfile(base);
    saveConfirmedProfile(finalProfile, draft);
    toast.success("Profile confirmed and saved.");
    router.push("/profile");
  };

  const progressPct = isReview ? 100 : Math.round(((draft.step + 1) / WORKER_STEP_COUNT) * 100);
  const questionText = isReview ? `${t.reviewTitle}. ${t.reviewDesc}` : `${currentStep!.title}. ${currentStep!.hint}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Top header: Eyebrow + Language switcher + Save & exit */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Eyebrow>{t.eyebrow}</Eyebrow>
        <div className="flex flex-wrap items-center gap-2">
          {ENTRY_LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => {
                read.stop();
                speech.stop();
                patch({ lang: l.code });
              }}
              aria-pressed={lang === l.code}
              className={cn(
                "min-h-10 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                lang === l.code ? "border-ember bg-ember text-ember-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {l.native}
            </button>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={saveAndExit} className="min-h-10">
            <Save className="size-3.5" aria-hidden /> {t.saveExit}
          </Button>
        </div>
      </div>

      {/* Progress */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{isReview ? t.reviewTitle : t.stepOf(draft.step + 1, WORKER_STEP_COUNT)}</span>
          <span className="tabular-nums font-medium text-foreground">{progressPct}%</span>
        </div>
        <Progress value={progressPct} aria-label={isReview ? "Review step" : t.stepOf(draft.step + 1, WORKER_STEP_COUNT)} />
      </div>

      {/* Main single-question card */}
      <div className="rounded-3xl border border-border bg-card p-6 shadow-sm md:p-8 space-y-6">
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold leading-snug md:text-3xl">
            {isReview ? t.reviewTitle : currentStep!.title}
          </h1>
          <p className="text-base text-muted-foreground">
            {isReview ? t.reviewDesc : currentStep!.hint}
          </p>

          {/* Read aloud + Slower + Optional Voice Input */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="button" variant="outline" size="lg" onClick={() => read.speak(questionText)} className="min-h-11">
              {read.speaking ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              {read.speaking ? t.stopListen : t.listen}
            </Button>
            <Button
              type="button"
              variant={read.slower ? "secondary" : "outline"}
              size="lg"
              aria-pressed={read.slower}
              onClick={() => read.setSlower((v) => !v)}
              className="min-h-11"
            >
              {t.slower}
            </Button>
            {!isReview && draft.step !== 6 && draft.step !== 8 && draft.step !== 9 && draft.step !== 10 && draft.step !== 2 && (
              <Button
                type="button"
                variant={speech.listening ? "ember" : "outline"}
                size="lg"
                onClick={speech.toggle}
                className="min-h-11"
              >
                {speech.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                {speech.listening ? t.listening : t.speak}
              </Button>
            )}
          </div>
          {speech.unsupported && (
            <p role="status" className="text-sm text-muted-foreground">{t.micUnavailable}</p>
          )}
        </div>

        {/* Step content */}
        {draft.step === 0 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label={t.steps.occupation.title}>
              {OCCUPATIONS.map((id) => {
                const active = draft.occupation === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => patch({ occupation: id })}
                    className={cn(
                      "flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border p-4 text-center transition-colors",
                      active ? "border-ember bg-ember/10 text-foreground" : "border-border bg-background hover:border-foreground/30",
                    )}
                  >
                    <OccupationIllustration id={id} className="size-10 text-foreground" />
                    <span className="text-sm font-medium">{tradeNames[id]}</span>
                  </button>
                );
              })}
            </div>
            <div className="space-y-2">
              <label htmlFor="occ-custom" className="block text-sm font-medium">{t.typeOrSpeak}</label>
              <Input
                id="occ-custom"
                value={draft.occupationCustom}
                onChange={(e) => patch({ occupationCustom: e.target.value })}
                placeholder={t.steps.occupation.placeholder}
                className="h-12 rounded-xl text-base"
              />
            </div>
          </div>
        )}

        {(draft.step === 1 || draft.step === 3 || draft.step === 4) && (() => {
          const field = draft.step === 1 ? "skills" : draft.step === 3 ? "tasks" : "tools";
          const chipOptions = suggestions[field];
          const selected = draft[field];
          const custom = selected.filter((s) => !chipOptions.includes(s));
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2.5">
                {chipOptions.map((c) => {
                  const active = selected.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleChip(field, c)}
                      className={cn(
                        "inline-flex min-h-12 items-center gap-2 rounded-full border px-4 py-2 text-base transition-colors",
                        active ? "border-ember bg-ember text-ember-foreground" : "border-border bg-background hover:border-foreground/30",
                      )}
                    >
                      {active && <Check className="size-4" aria-hidden />} {c}
                    </button>
                  );
                })}
                {custom.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => removeChip(field, c)}
                    className="inline-flex min-h-12 items-center gap-2 rounded-full border border-ember bg-ember/15 px-4 py-2 text-base text-foreground"
                    aria-label={`Remove ${c}`}
                  >
                    {c} <X className="size-4" aria-hidden />
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addChip(field, textInput);
                }}
                className="flex gap-2"
              >
                <Input
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={currentStep!.placeholder}
                  aria-label={t.typeOrSpeak}
                  className="h-12 flex-1 rounded-xl text-base"
                />
                <Button type="submit" variant="outline" size="lg" className="min-h-12 px-5">
                  <Plus className="size-4" /> {t.addBtn}
                </Button>
              </form>
              {draft.step === 1 && (
                <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldAlert className="size-3.5 text-ember" aria-hidden />
                  {t.selfReportedBadge} — {t.notVerifiedBadge}
                </p>
              )}
            </div>
          );
        })()}

        {draft.step === 2 && (
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t.steps.experience.title}>
            {EXPERIENCE_BANDS.map((band: ExperienceBand) => {
              const active = draft.experienceYears === band;
              return (
                <button
                  key={band}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => patch({ experienceYears: band })}
                  className={cn(
                    "flex min-h-16 items-center justify-between rounded-2xl border px-5 py-4 text-left text-base font-medium transition-colors",
                    active ? "border-ember bg-ember/10 text-foreground" : "border-border bg-background hover:border-foreground/30",
                  )}
                >
                  <span>{t.experienceLabels[band]}</span>
                  {active && <Check className="size-5 text-ember" aria-hidden />}
                </button>
              );
            })}
          </div>
        )}

        {draft.step === 5 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              {t.prevWorkChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() =>
                    patch({
                      previousWork: draft.previousWork.includes(chip)
                        ? draft.previousWork
                        : [draft.previousWork.trim(), chip].filter(Boolean).join(", "),
                    })
                  }
                  className="min-h-11 rounded-full border border-border bg-background px-4 py-2 text-sm hover:border-foreground/30"
                >
                  + {chip}
                </button>
              ))}
            </div>
            <Textarea
              value={draft.previousWork}
              onChange={(e) => patch({ previousWork: e.target.value })}
              placeholder={t.steps.previousWork.placeholder}
              rows={3}
              className="rounded-xl text-base"
            />
          </div>
        )}

        {draft.step === 6 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-secondary/40 p-4 text-sm text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">{t.photoPrivacy}</p>
              <p>{t.photoNotProof}</p>
            </div>
            <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3.5 text-sm">
              <input
                type="checkbox"
                checked={photoConsent}
                onChange={(e) => setPhotoConsent(e.target.checked)}
                className="mt-0.5 size-5 accent-ember"
              />
              <span>{t.photoConsent}</span>
            </label>
            <input
              ref={fileRef}
              type="file"
              accept={ALLOWED_PHOTO_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => void handlePhotoUpload(e.target.files?.[0] ?? null)}
            />
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={!photoConsent || photoBusy || draft.photos.length >= MAX_PHOTOS}
              onClick={() => fileRef.current?.click()}
              className="min-h-12 w-full sm:w-auto"
            >
              {photoBusy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              {t.photoAdd} ({draft.photos.length}/{MAX_PHOTOS})
            </Button>
            {photoError && <p role="alert" className="text-sm text-destructive">{photoError}</p>}
            {draft.photos.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {draft.photos.map((ph) => (
                  <div key={ph.id} className="overflow-hidden rounded-xl border border-border bg-background">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ph.dataUrl} alt={ph.name} className="h-32 w-full object-cover" />
                    <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                      <span className="truncate">{ph.name}</span>
                      <button
                        type="button"
                        onClick={() => patch({ photos: draft.photos.filter((x) => x.id !== ph.id) })}
                        aria-label={`${t.photoRemove}: ${ph.name}`}
                        className="rounded-md p-1 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {draft.step === 7 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              {WORK_LOCATION_SUGGESTIONS.map((city) => {
                const active = draft.location.toLowerCase() === city.toLowerCase();
                return (
                  <button
                    key={city}
                    type="button"
                    aria-pressed={active}
                    onClick={() => patch({ location: city })}
                    className={cn(
                      "min-h-11 rounded-full border px-4 py-2 text-base transition-colors",
                      active ? "border-ember bg-ember text-ember-foreground" : "border-border bg-background hover:border-foreground/30",
                    )}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
            <Input
              value={draft.location}
              onChange={(e) => patch({ location: e.target.value })}
              placeholder={t.steps.location.placeholder}
              className="h-12 rounded-xl text-base"
            />
          </div>
        )}

        {draft.step === 8 && (
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t.steps.travel.title}>
            {TRAVEL_PREFS.map((tp: TravelPref) => {
              const active = draft.travelPref === tp;
              return (
                <button
                  key={tp}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => patch({ travelPref: tp })}
                  className={cn(
                    "flex min-h-20 flex-col items-start justify-center rounded-2xl border p-4 text-left transition-colors",
                    active ? "border-ember bg-ember/10 text-foreground" : "border-border bg-background hover:border-foreground/30",
                  )}
                >
                  <span className="font-semibold">{t.travelLabels[tp].title}</span>
                  <span className="text-sm text-muted-foreground">{t.travelLabels[tp].desc}</span>
                </button>
              );
            })}
          </div>
        )}

        {draft.step === 9 && (
          <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label={t.steps.workTypes.title}>
            {WORK_TYPES.map((wt) => {
              const active = draft.workTypes.includes(wt);
              return (
                <button
                  key={wt}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleWorkType(wt)}
                  className={cn(
                    "flex min-h-16 items-center justify-between rounded-2xl border px-5 py-4 text-left text-base font-medium transition-colors",
                    active ? "border-ember bg-ember/10 text-foreground" : "border-border bg-background hover:border-foreground/30",
                  )}
                >
                  <span>{t.workTypeLabels[wt]}</span>
                  {active && <Check className="size-5 text-ember" aria-hidden />}
                </button>
              );
            })}
          </div>
        )}

        {draft.step === 10 && (
          <div className="flex flex-wrap gap-2.5" role="group" aria-label={t.steps.languages.title}>
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = draft.languagesSpoken.includes(opt.code);
              return (
                <button
                  key={opt.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleLanguage(opt.code)}
                  className={cn(
                    "inline-flex min-h-12 items-center gap-2 rounded-full border px-4 py-2 text-base transition-colors",
                    active ? "border-ember bg-ember text-ember-foreground" : "border-border bg-background hover:border-foreground/30",
                  )}
                >
                  {active && <Check className="size-4" aria-hidden />} {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {draft.step === 11 && (
          <div className="space-y-4">
            <Textarea
              value={draft.certifications}
              onChange={(e) => patch({ certifications: e.target.value })}
              placeholder={t.steps.certs.placeholder}
              rows={3}
              className="rounded-xl text-base"
            />
            <div className="space-y-2 pt-2">
              <label htmlFor="worker-name" className="block text-sm font-medium">{t.nameLabel}</label>
              <Input
                id="worker-name"
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder={t.namePlaceholder}
                className="h-12 rounded-xl text-base"
              />
            </div>
          </div>
        )}

        {isReview && (
          <div className="space-y-6">
            {isGuest && (
              <p role="note" className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
                <FlaskConical className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                <span>{t.demoWarning}</span>
              </p>
            )}

            <dl className="divide-y divide-border rounded-2xl border border-border bg-background">
              {[
                { step: 0, label: t.steps.occupation.title, value: occupationLabel(draft) || "—" },
                { step: 1, label: t.steps.skills.title, value: draft.skills.join(", ") || "—" },
                { step: 2, label: t.steps.experience.title, value: draft.experienceYears ? t.experienceLabels[draft.experienceYears] : "—" },
                { step: 3, label: t.steps.tasks.title, value: draft.tasks.join(", ") || "—" },
                { step: 4, label: t.steps.tools.title, value: draft.tools.join(", ") || "—" },
                { step: 5, label: t.steps.previousWork.title, value: draft.previousWork || "—" },
                { step: 6, label: t.steps.photos.title, value: draft.photos.length ? `${draft.photos.length} photo(s) — ${t.photoNotProof}` : "None" },
                { step: 7, label: t.steps.location.title, value: draft.location || "—" },
                { step: 8, label: t.steps.travel.title, value: draft.travelPref ? t.travelLabels[draft.travelPref].title : "—" },
                { step: 9, label: t.steps.workTypes.title, value: draft.workTypes.map((w) => t.workTypeLabels[w]).join(", ") || "—" },
                { step: 10, label: t.steps.languages.title, value: draft.languagesSpoken.map(formatLanguageName).join(", ") || "—" },
                { step: 11, label: t.steps.certs.title, value: draft.certifications ? `${draft.certifications} (${t.notVerifiedBadge})` : "None reported" },
              ].map((row) => (
                <div key={row.step} className="flex items-start justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{row.label}</dt>
                    <dd className="mt-1 text-base">{row.value}</dd>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => goTo(row.step)} className="shrink-0">
                    <Pencil className="size-3.5" aria-hidden /> {t.edit}
                  </Button>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" size="lg" onClick={() => void buildPreview()} disabled={generating} className="min-h-12">
                {generating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {generating ? t.generating : t.generateBtn}
              </Button>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
                <ShieldAlert className="size-3.5 text-ember" aria-hidden />
                {t.selfReportedBadge} · {t.notVerifiedBadge}
              </span>
            </div>

            {preview && (
              <div className="rounded-2xl border border-ember/30 bg-ember/[0.04] p-4 space-y-2 text-sm">
                <p className="font-medium text-foreground">
                  {preview.mode === "ai" ? t.generatedAiNote : t.generatedLocalNote}
                </p>
                <p className="text-muted-foreground">
                  <strong className="text-foreground">{preview.profile.personal.headline || "Skilled Worker"}</strong>
                  {preview.profile.personal.location ? ` · ${preview.profile.personal.location}` : ""}
                </p>
                <p className="text-muted-foreground">
                  {preview.profile.skills.length} skill(s), {preview.profile.experience.length} experience entry(ies), {preview.profile.certifications.length} certification(s) — all marked unverified / self-reported.
                </p>
              </div>
            )}

            <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-4 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 size-5 accent-ember"
              />
              <span>{t.confirmCheckbox}</span>
            </label>
          </div>
        )}

        {/* Navigation footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={draft.step === 0}
            onClick={() => goTo(draft.step - 1)}
            className="min-h-12 px-5 text-base"
          >
            <ArrowLeft className="size-4" aria-hidden /> {t.back}
          </Button>

          {!isReview ? (
            <div className="flex flex-wrap gap-2">
              {currentStep?.optional && (
                <Button type="button" variant="ghost" size="lg" onClick={() => goTo(draft.step + 1)} className="min-h-12">
                  {t.skip}
                </Button>
              )}
              <Button type="button" variant="ember" size="lg" onClick={() => goTo(draft.step + 1)} className="min-h-12 px-6 text-base">
                {t.next} <ArrowRight className="size-4" aria-hidden />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ember"
              size="lg"
              disabled={!confirmed}
              onClick={confirmAndSave}
              className="min-h-12 px-6 text-base"
            >
              <Check className="size-4" aria-hidden /> {t.confirmSaveBtn}
            </Button>
          )}
        </div>
      </div>

      {/* Separate student / fresher journey */}
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/onboarding" className={cn(buttonVariants({ variant: "link", size: "sm" }), "text-ember-ink")}>
          {t.studentLink} →
        </Link>
      </p>
    </div>
  );
}
