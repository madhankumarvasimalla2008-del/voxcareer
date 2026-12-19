"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Briefcase, Camera, Check, GraduationCap, Hammer, Info, Loader2, MapPin, Mic } from "lucide-react";
import { toast } from "sonner";
import { Eyebrow } from "@/components/brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";
import { OccupationIllustration } from "./occupation-illustrations";
import { ENTRY_COPY, ENTRY_LANGS, resolveEntryLang, type EntryActionId, type EntryLang, type OccupationId } from "./translations";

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

const ACTION_DEST: Record<EntryActionId, string> = {
  skill: "/worker",
  work: "/profile",
  job: "/jobs",
  vox: "/interview",
};

const ACTION_ICONS: Record<EntryActionId, typeof Hammer> = {
  skill: Hammer,
  work: Camera,
  job: Briefcase,
  vox: Mic,
};

/**
 * Worker-first accessible entry point:
 * - 4 primary actions (I know a skill, Show my work, Find a job, Talk to VOX)
 * - Occupation illustrations, large touch targets, EN / TE / HI switcher
 * - Visible text interaction + Back / Continue controls (no speaking required)
 * - Separate Student / Fresher path (/onboarding)
 */
export function WorkerEntry() {
  const router = useRouter();
  const { account, isGuest, hydrated, prefs, update, enterGuestDemo } = useCareer();
  const [localLang, setLocalLang] = useState<EntryLang>("en");
  const [selectedAction, setSelectedAction] = useState<EntryActionId | null>(null);
  const [selectedTrade, setSelectedTrade] = useState<OccupationId | null>(null);
  const [typedSkill, setTypedSkill] = useState("");
  const [workLocation, setWorkLocation] = useState(""); // optional, typed only: never browser geolocation
  const [busy, setBusy] = useState(false);

  const lang: EntryLang = hydrated ? resolveEntryLang(prefs.language) : localLang;
  const t = ENTRY_COPY[lang];

  const setLang = (next: EntryLang) => {
    setLocalLang(next);
    if (hydrated) update({ prefs: { ...prefs, language: next } });
  };

  const navigateWithSession = async (dest: string) => {
    if (account || isGuest) {
      if (hydrated) update({ prefs: { ...prefs, language: lang } });
      router.push(dest);
      return;
    }
    setBusy(true);
    const res = await enterGuestDemo();
    if (res.ok) {
      // Full page load avoids Next's prefetched signed-out redirect to /login.
      location.assign(dest);
      return;
    }
    setBusy(false);
    toast.error(res.error ?? "Please log in to continue.");
    router.push(`/login?next=${encodeURIComponent(dest)}`);
  };

  const handleActionClick = (id: EntryActionId) => {
    if (id === "skill") {
      setSelectedAction("skill");
      return;
    }
    void navigateWithSession(ACTION_DEST[id]);
  };

  const canContinue = !!selectedTrade || typedSkill.trim().length > 0;

  return (
    <section aria-labelledby="worker-entry-title" className="mx-auto w-full max-w-5xl px-4 pb-10 pt-8 md:px-6 md:pt-12">
      <div className="rounded-3xl border border-border bg-card/80 p-4 shadow-sm sm:p-6 md:p-10">
        {/* Top bar: Eyebrow + EN / TE / HI language switcher */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Eyebrow>{t.eyebrow}</Eyebrow>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t.chooseLang}>
            {ENTRY_LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                aria-pressed={lang === l.code}
                className={cn(
                  "min-h-11 rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  lang === l.code
                    ? "border-ember bg-ember text-ember-foreground"
                    : "border-border bg-background text-foreground hover:border-foreground/30",
                )}
              >
                {l.native}
              </button>
            ))}
          </div>
        </div>

        <h2 id="worker-entry-title" className="mt-6 text-3xl font-medium leading-tight break-words hyphens-auto md:text-5xl">
          {t.principle}
        </h2>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground md:text-lg">{t.sub}</p>

        {selectedAction !== "skill" ? (
          <>
            {/* 4 large touch-friendly entry cards */}
            {/* 4 equal entry cards: same surface; the brand accent is on the icon, hover, focus and press */}
            <div className="mt-8 grid gap-4 md:grid-cols-2" role="group" aria-label={t.chooseStart}>
              {(["skill", "work", "job", "vox"] as EntryActionId[]).map((id) => {
                const Icon = ACTION_ICONS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleActionClick(id)}
                    aria-describedby={`entry-hint-${id}`}
                    className={cn(
                      "group flex min-h-28 flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-4 text-left sm:flex-nowrap sm:gap-4 sm:p-5 transition-[border-color,background-color,box-shadow,transform] duration-150",
                      "hover:border-ember/60 hover:bg-ember/5 active:scale-[0.99] active:bg-ember/10",
                      "focus-visible:border-ember focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ember/40",
                      "disabled:cursor-wait disabled:opacity-60",
                    )}
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ember/12 sm:size-14 text-ember transition-colors group-hover:bg-ember group-hover:text-ember-foreground">
                      <Icon className="size-7" aria-hidden />
                    </span>
                    {/* flex-basis in rem: with very large text on a phone the label drops below the icon instead of overflowing */}
                    <span className="min-w-0 flex-[1_1_9rem]">
                      <span className="block text-xl font-semibold leading-snug break-words">{t.actions[id].title}</span>
                      <span id={`entry-hint-${id}`} className="mt-1 block text-sm text-muted-foreground break-words">
                        {t.actions[id].hint}
                      </span>
                    </span>
                    <ArrowRight className="hidden size-5 shrink-0 text-muted-foreground transition-transform sm:block group-hover:translate-x-0.5 group-hover:text-ember" aria-hidden />
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          /* Step view for "I know a skill": occupation illustrations + visible text input + Back/Continue */
          <div role="region" aria-labelledby="worker-trades-title" className="mt-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id="worker-trades-title" className="text-xl font-semibold break-words">{t.tradesTitle}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t.tradesHint}</p>
              </div>
              <Button type="button" variant="ghost" size="lg" onClick={() => setSelectedAction(null)} className="min-h-11 px-3 h-auto whitespace-normal py-2.5 text-left">
                <ArrowLeft className="size-4" aria-hidden /> {t.back}
              </Button>
            </div>

            {/* Toggle buttons (aria-pressed): each is a normal Tab stop; tap again to clear */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label={t.tradesTitle}>
              {OCCUPATIONS.map((id) => {
                const active = selectedTrade === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedTrade(active ? null : id)}
                    className={cn(
                      "relative flex min-h-28 flex-col items-center justify-center gap-2.5 rounded-2xl border p-4 text-center transition-[border-color,background-color,transform] duration-150 active:scale-[0.98]",
                      "focus-visible:border-ember focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ember/40",
                      active ? "border-ember bg-ember/10 text-foreground" : "border-border bg-background hover:border-ember/50 hover:bg-ember/5",
                    )}
                  >
                    {active && <Check className="absolute right-2.5 top-2.5 size-4 text-ember" aria-hidden />}
                    <OccupationIllustration id={id} className="size-11 text-foreground" />
                    <span className="text-base font-medium break-words">{t.trades[id]}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="worker-skill-input" className="block text-sm font-medium">{t.typeLabel}</label>
                <Input
                  id="worker-skill-input"
                  value={typedSkill}
                  onChange={(e) => setTypedSkill(e.target.value)}
                  placeholder={t.typePlaceholder}
                  autoComplete="off"
                  maxLength={80}
                  aria-describedby="worker-continue-hint"
                  className="h-12 rounded-xl text-base"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="worker-location-input" className="flex items-center gap-1.5 text-sm font-medium">
                  <MapPin className="size-4 text-muted-foreground" aria-hidden /> {t.locationLabel}
                  <span className="font-normal text-muted-foreground">({t.optional})</span>
                </label>
                <Input
                  id="worker-location-input"
                  value={workLocation}
                  onChange={(e) => setWorkLocation(e.target.value)}
                  placeholder={t.locationPlaceholder}
                  autoComplete="address-level2"
                  maxLength={80}
                  aria-describedby="worker-location-hint"
                  className="h-12 rounded-xl text-base"
                />
                <p id="worker-location-hint" className="text-xs text-muted-foreground">{t.locationHint}</p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <Button type="button" variant="outline" size="lg" onClick={() => setSelectedAction(null)} className="min-h-12 px-5 text-base h-auto whitespace-normal py-2.5 text-left">
                <ArrowLeft className="size-4" aria-hidden /> {t.back}
              </Button>
              <div className="flex flex-col gap-2 sm:items-end">
                <Button
                  type="button"
                  variant="ember"
                  size="lg"
                  disabled={!canContinue || busy}
                  aria-describedby="worker-continue-hint"
                  onClick={() => {
                    const qs = new URLSearchParams({ lang });
                    if (selectedTrade) qs.set("trade", selectedTrade);
                    if (typedSkill.trim()) qs.set("skill", typedSkill.trim());
                    if (workLocation.trim()) qs.set("location", workLocation.trim());
                    void navigateWithSession(`/worker/onboarding?${qs.toString()}`);
                  }}
                  className="min-h-12 px-6 text-base h-auto whitespace-normal py-2.5 text-left"
                >
                  {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {t.continueBtn} <ArrowRight className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
            <p id="worker-continue-hint" role="status" aria-live="polite"
              className={cn("flex items-start gap-2 rounded-xl p-3 text-sm", canContinue ? "bg-secondary/50 text-muted-foreground" : "bg-amber-500/10 text-foreground")}>
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{canContinue ? t.continueNote : t.emptyHint}</span>
            </p>
          </div>
        )}

        {/* Separate Student / Fresher path */}
        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-border pt-5 sm:flex-row sm:items-center">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <GraduationCap className="size-4 shrink-0 text-ember" aria-hidden />
            <span>{t.studentLabel}</span>
          </p>
          <Link href="/onboarding" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "min-h-11 max-w-full h-auto whitespace-normal py-2.5 text-left")}>
            {t.studentCta} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
