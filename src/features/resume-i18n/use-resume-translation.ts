"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useCareer } from "@/lib/store";
import type { Profile } from "@/lib/types";
import { applyTranslations, keepTerms, mergeCache, missingTexts, needsTranslation, nextBatch, resumeTexts, type ResumeLang, type TranslationCache } from "./translate";

const SEP = "\u0000";

/**
 * The resume in the selected language. Only texts that aren't cached yet are sent (debounced, one request
 * at a time), so switching back and forth or re-rendering never re-translates. Failures keep the original.
 */
export function useResumeTranslation(profile: Profile) {
  const { prefs, resumeLang, resumeTranslations, update } = useCareer();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inflight = useRef(false);

  const target = resumeLang === "original" ? null : resumeLang;
  const cache = useMemo<TranslationCache>(() => (target ? resumeTranslations[target] ?? {} : {}), [target, resumeTranslations]);
  const missingKey = target ? missingTexts(profile, target, cache, prefs.language).join(SEP) : "";

  const translate = useEffectEvent(async (lang: NonNullable<typeof target>, missing: string[]) => {
    if (inflight.current) return; // the finished request re-renders, and the next batch goes then
    inflight.current = true;
    setBusy(true);
    try {
      const { send, tooLong } = nextBatch(missing);
      const add: TranslationCache = Object.fromEntries(tooLong.map((t) => [t, null]));
      if (send.length) {
        const res = await fetch("/api/resume/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ language: lang, items: send.map((text, i) => ({ id: `t${i}`, text })), keep: keepTerms(profile.personal.name, send) }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error ?? "Translation failed. Your original resume is unchanged.");
        send.forEach((t, i) => {
          const v = data?.translations?.[`t${i}`];
          add[t] = typeof v === "string" ? v : null; // null = kept in the original language
        });
      }
      // Separate from the profile; entries for texts edited away meanwhile are dropped.
      update((s) => ({ resumeTranslations: { ...s.resumeTranslations, [lang]: mergeCache(s.resumeTranslations[lang], add, s.profile ? resumeTexts(s.profile) : []) } }));
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Couldn't reach the server to translate. Your original resume is unchanged.");
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  });

  useEffect(() => {
    if (!target || !missingKey || error) return;
    const timer = setTimeout(() => void translate(target, missingKey.split(SEP)), 600); // debounce edits
    return () => clearTimeout(timer);
  }, [target, missingKey, error]);

  const kept = target ? resumeTexts(profile).filter((t) => cache[t] === null && needsTranslation(target, t, prefs.language)).length : 0;

  return {
    lang: resumeLang,
    target,
    view: target ? applyTranslations(profile, cache) : profile,
    ready: !target || !missingKey, // every text translated (or deliberately kept)
    busy: busy || (!!missingKey && !error),
    error,
    kept,
    retry: () => setError(null),
    select: (l: ResumeLang) => { setError(null); update({ resumeLang: l }); },
  };
}
