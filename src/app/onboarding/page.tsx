"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Mic } from "lucide-react";
import { Logo } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";
import { Waveform } from "@/components/waveform";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GOALS, LANGUAGES } from "@/lib/demo-data";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";

const STEPS = ["Welcome", "Language", "Goal"];

export default function Onboarding() {
  const router = useRouter();
  const { prefs, update } = useCareer();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(prefs.name);
  const [language, setLanguage] = useState(prefs.language);
  const [goal, setGoal] = useState(prefs.goal);

  const canNext = [name.trim().length > 0, !!language, !!goal][step];

  const next = () => {
    if (!canNext) return;
    if (step < 2) return setStep(step + 1);
    update({ prefs: { name: name.trim(), language, goal, onboarded: true } });
    router.push("/interview");
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4">
        <Logo />
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/interview")} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
            Skip
          </button>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl px-4">
        <div className="flex gap-2" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}>
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1">
              <div className="h-1 overflow-hidden rounded-full bg-secondary">
                <motion.div className="h-full bg-ember" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.4 }} />
              </div>
              <p className={cn("mt-2 text-xs", i === step ? "text-foreground" : "text-muted-foreground")}>{s}</p>
            </div>
          ))}
        </div>
      </div>

      <form className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-10"
        onSubmit={(e) => { e.preventDefault(); next(); }}>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="flex-1">
            {step === 0 && (
              <div className="flex flex-col items-start">
                <div className="h-20 w-full max-w-sm"><Waveform bars={40} /></div>
                <h1 className="mt-8 text-4xl font-medium md:text-5xl">
                  Welcome. <span className="font-heading italic font-normal text-ember">Let&apos;s hear your story.</span>
                </h1>
                <p className="mt-4 max-w-lg text-muted-foreground">
                  In the next few minutes you&apos;ll chat with Vox, our AI interviewer. No forms, no blank pages — just talk.
                  First, what should we call you?
                </p>
                <label htmlFor="name" className="mt-10 text-sm text-muted-foreground">Your first name</label>
                <Input id="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aisha"
                  className="mt-2 h-12 max-w-sm rounded-xl px-4 text-base" />
              </div>
            )}

            {step === 1 && (
              <div>
                <h1 className="text-3xl font-medium md:text-4xl">Which language feels most natural?</h1>
                <p className="mt-3 text-muted-foreground">Vox will interview you in this language. You can switch any time.</p>
                <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Interview language">
                  {LANGUAGES.map((l) => (
                    <button key={l.code} type="button" role="radio" aria-checked={language === l.code}
                      onClick={() => setLanguage(l.code)}
                      className={cn("relative rounded-xl border p-4 text-left transition-all hover:border-foreground/30",
                        language === l.code ? "border-ember bg-ember/[0.06]" : "border-border bg-card")}>
                      <span className="block text-lg">{l.native}</span>
                      <span className="text-sm text-muted-foreground">{l.label}</span>
                      {language === l.code && <Check className="absolute right-3 top-3 size-4 text-ember" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <h1 className="text-3xl font-medium md:text-4xl">What are you working towards, {name || "friend"}?</h1>
                <p className="mt-3 text-muted-foreground">This shapes the questions Vox asks and the roles we recommend.</p>
                <div className="mt-8 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Career goal">
                  {GOALS.map((g) => (
                    <button key={g.id} type="button" role="radio" aria-checked={goal === g.id} onClick={() => setGoal(g.id)}
                      className={cn("flex items-start justify-between gap-3 rounded-xl border p-5 text-left transition-all hover:border-foreground/30",
                        goal === g.id ? "border-ember bg-ember/[0.06]" : "border-border bg-card")}>
                      <span>
                        <span className="block font-medium">{g.title}</span>
                        <span className="text-sm text-muted-foreground">{g.desc}</span>
                      </span>
                      <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border",
                        goal === g.id ? "border-ember bg-ember text-ember-foreground" : "border-border")}>
                        {goal === g.id && <Check className="size-3" />}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-10 flex items-center justify-between border-t border-border pt-6">
          <Button type="button" variant="ghost" size="lg" onClick={() => setStep(step - 1)} disabled={step === 0}>
            <ArrowLeft /> Back
          </Button>
          <Button type="submit" variant="ember" size="xl" disabled={!canNext}>
            {step < 2 ? <>Continue <ArrowRight /></> : <><Mic /> Start voice interview</>}
          </Button>
        </div>
      </form>
    </div>
  );
}
