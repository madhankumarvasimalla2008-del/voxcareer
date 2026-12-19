"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { HelpCircle, Keyboard, Volume2, VolumeX } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isPublicPath } from "@/lib/cloud";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ENTRY_COPY, ENTRY_LANGS, resolveEntryLang, type EntryLang } from "./translations";

const SPEECH_LOCALE: Record<EntryLang, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

/** Persistent VOX Help button: deterministic, mic-free guidance with optional slow read-aloud. */
export function VoxHelpButton() {
  const pathname = usePathname();
  const { prefs, update, hydrated } = useCareer();
  const [open, setOpen] = useState(false);
  const [localLang, setLocalLang] = useState<EntryLang>("en");
  const [slower, setSlower] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const lang: EntryLang = hydrated ? resolveEntryLang(prefs.language) : localLang;
  const t = ENTRY_COPY[lang];
  // The mobile tab bar exists only on the signed-in app pages (src/app/(app)); elsewhere the button sits in the corner.
  const tabBar = !(isPublicPath(pathname) || pathname.startsWith("/onboarding") || pathname.startsWith("/employer"));

  const changeLang = (next: EntryLang) => {
    setLocalLang(next);
    if (hydrated) update({ prefs: { ...prefs, language: next } });
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  };

  const toggleListen = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`${t.voxHelpTitle}. ${t.voxHelpDesc} ${t.voxHelpNoMic}`);
    u.lang = SPEECH_LOCALE[lang];
    u.rate = slower ? 0.72 : 0.95;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const close = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="ember"
        size="lg"
        onClick={() => setOpen(true)}
        aria-label={t.voxHelpBtn}
        aria-haspopup="dialog"
        // Phones: a 48px icon button (label kept for screen readers), above the tab bar where there is one;
        // app pages leave pb-36 so the last content scrolls clear of it.
        className={cn(
          "fixed right-4 z-40 size-12 rounded-full p-0 shadow-lg focus-visible:ring-3 focus-visible:ring-ember/40 sm:size-auto sm:min-h-12 sm:px-4 md:bottom-6 md:right-6",
          tabBar ? "bottom-[calc(5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]",
        )}
      >
        <HelpCircle className="size-5" aria-hidden />
        <span className="hidden sm:inline">{t.voxHelpBtn}</span>
      </Button>

      <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">{t.voxHelpTitle}</DialogTitle>
            <DialogDescription className="text-base leading-relaxed">{t.voxHelpDesc}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="lg" onClick={toggleListen} className="min-h-11">
                {speaking ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                {speaking ? t.voxHelpStop : t.voxHelpListen}
              </Button>
              <Button
                type="button"
                variant={slower ? "secondary" : "outline"}
                size="lg"
                aria-pressed={slower}
                onClick={() => setSlower((v) => !v)}
                className="min-h-11"
              >
                {t.voxHelpSlow}
              </Button>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/40 p-3.5 text-sm">
              <Keyboard className="mt-0.5 size-5 shrink-0 text-ember" aria-hidden />
              <p className="text-muted-foreground">{t.voxHelpNoMic}</p>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">{t.chooseLang}</p>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={t.chooseLang}>
                {ENTRY_LANGS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => changeLang(l.code)}
                    aria-pressed={lang === l.code}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                      lang === l.code ? "border-ember bg-ember/10 text-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {l.native}
                  </button>
                ))}
              </div>
            </div>

            {pathname !== "/onboarding" && (
              <div className="border-t border-border pt-3 text-sm">
                <p className="text-muted-foreground">{t.studentLabel}</p>
                <Link href="/onboarding" onClick={close} className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0 text-ember-ink")}>
                  {t.studentCta} →
                </Link>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={close} className="min-h-11 w-full sm:w-auto">
              {t.voxHelpClose}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
