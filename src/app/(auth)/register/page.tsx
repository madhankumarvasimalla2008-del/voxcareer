"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Check, Wrench } from "lucide-react";
import { GuestDemoButton } from "@/components/account";
import { Logo } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";
import { buttonVariants } from "@/components/ui/button";
import { ENTRY_LANGS, type EntryLang } from "@/features/worker-entry/translations";
import { cn } from "@/lib/utils";
import { DemoNotice, TextLink } from "../auth-ui";

const COPY: Record<EntryLang, {
  title: string;
  subtitle: string;
  workerTitle: string;
  workerBullets: string[];
  workerCta: string;
  companyTitle: string;
  companyBullets: string[];
  companyCta: string;
  already: string;
  login: string;
  guestHint: string;
}> = {
  en: {
    title: "How do you want to use VOXCAREER?",
    subtitle: "Choose the account type that fits you. Both use one secure sign-in system.",
    workerTitle: "WORKER",
    workerBullets: [
      "Find daily work.",
      "Apply for monthly employment.",
      "Create a skill profile.",
      "Manage service requests.",
    ],
    workerCta: "Register as a Worker",
    companyTitle: "COMPANY",
    companyBullets: [
      "Discover skilled workers.",
      "Post daily service requirements.",
      "Publish monthly vacancies.",
      "Manage applications and hiring.",
    ],
    companyCta: "Register as a Company",
    already: "Already have an account?",
    login: "Log in",
    guestHint: "Just exploring? Try the isolated fictional Guest Demo without creating an account.",
  },
  te: {
    title: "మీరు VOXCAREER ను ఎలా ఉపయోగించాలనుకుంటున్నారు?",
    subtitle: "మీకు సరిపోయే అకౌంట్ రకాన్ని ఎంచుకోండి.",
    workerTitle: "కార్మికుడు (WORKER)",
    workerBullets: [
      "రోజువారీ పనులు పొందండి.",
      "నెలవారీ ఉద్యోగాలకు దరఖాస్తు చేయండి.",
      "మీ నైపుణ్య ప్రొఫైల్ రూపొందించండి.",
      "సర్వీస్ రిక్వెస్ట్‌లను నిర్వహించండి.",
    ],
    workerCta: "కార్మికుడిగా నమోదు చేసుకోండి",
    companyTitle: "కంపెనీ (COMPANY)",
    companyBullets: [
      "నైపుణ్యం గల కార్మికులను కనుగొనండి.",
      "రోజువారీ పని అవసరాలు పోస్ట్ చేయండి.",
      "నెలవారీ ఖాళీలను ప్రచురించండి.",
      "దరఖాస్తులు మరియు నియామకాలను నిర్వహించండి.",
    ],
    companyCta: "కంపెనీగా నమోదు చేసుకోండి",
    already: "ఇప్పటికే అకౌంట్ ఉందా?",
    login: "లాగిన్ అవ్వండి",
    guestHint: "కేవలం చూడాలనుకుంటున్నారా? అకౌంట్ లేకుండా DEMO మోడ్ ప్రయత్నించండి.",
  },
  hi: {
    title: "आप VOXCAREER का उपयोग कैसे करना चाहते हैं?",
    subtitle: "अपनी ज़रूरत के हिसाब से अकाउंट प्रकार चुनें।",
    workerTitle: "कारीगर / कामगार (WORKER)",
    workerBullets: [
      "रोज़ाना का काम खोजें।",
      "मासिक नौकरी के लिए आवेदन करें।",
      "अपना हुनर प्रोफ़ाइल बनाएं।",
      "सर्विस रिक्वेस्ट संभालें।",
    ],
    workerCta: "वर्कर के रूप में जुड़ें",
    companyTitle: "कंपनी / नियोक्ता (COMPANY)",
    companyBullets: [
      "हुनरमंद कारीगर खोजें।",
      "रोज़ाना काम की ज़रूरत पोस्ट करें।",
      "मासिक वेकेंसी प्रकाशित करें।",
      "आवेदन और भर्ती प्रबंधित करें।",
    ],
    companyCta: "कंपनी के रूप में जुड़ें",
    already: "पहले से अकाउंट है?",
    login: "लॉग इन करें",
    guestHint: "सिर्फ देखना चाहते हैं? बिना अकाउंट बनाए सुरक्षित DEMO मोड आज़माएं।",
  },
};

export default function RegisterRolePage() {
  const [lang, setLang] = useState<EntryLang>("en");
  const t = COPY[lang];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4">
        <Logo />
        <div className="flex items-center gap-2">
          {ENTRY_LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              aria-pressed={lang === l.code}
              className={cn(
                "min-h-9 rounded-full border px-3 text-xs font-medium transition-colors",
                lang === l.code ? "border-ember bg-ember text-ember-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {l.native}
            </button>
          ))}
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 pb-16 pt-8">
        <div className="text-center">
          <h1 className="text-3xl font-semibold md:text-4xl">{t.title}</h1>
          <p className="mt-2 text-base text-muted-foreground">{t.subtitle}</p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {/* WORKER */}
          <div className="flex flex-col rounded-3xl border-2 border-ember/40 bg-card p-7 shadow-sm">
            <span className="grid size-14 place-items-center rounded-2xl bg-ember/15 text-ember">
              <Wrench className="size-7" aria-hidden />
            </span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight">{t.workerTitle}</h2>
            <ul className="mt-4 flex-1 space-y-2.5 text-base text-muted-foreground">
              {t.workerBullets.map((b) => (
                <li key={b} className="flex items-start gap-2.5">
                  <Check className="mt-1 size-4 shrink-0 text-ember" aria-hidden />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <Link href={`/register/worker?lang=${lang}`} className={cn(buttonVariants({ variant: "ember", size: "xl" }), "mt-6 min-h-12 w-full")}>
              {t.workerCta} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          {/* COMPANY */}
          <div className="flex flex-col rounded-3xl border border-border bg-card p-7 shadow-sm">
            <span className="grid size-14 place-items-center rounded-2xl bg-secondary text-foreground">
              <Building2 className="size-7" aria-hidden />
            </span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight">{t.companyTitle}</h2>
            <ul className="mt-4 flex-1 space-y-2.5 text-base text-muted-foreground">
              {t.companyBullets.map((b) => (
                <li key={b} className="flex items-start gap-2.5">
                  <Check className="mt-1 size-4 shrink-0 text-foreground" aria-hidden />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <Link href={`/register/company?lang=${lang}`} className={cn(buttonVariants({ variant: "outline", size: "xl" }), "mt-6 min-h-12 w-full")}>
              {t.companyCta} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>

        <DemoNotice />

        <div className="mt-6 flex flex-col items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/30 p-4 text-sm sm:flex-row">
          <p className="text-muted-foreground">{t.guestHint}</p>
          <GuestDemoButton label="Try Guest Demo" />
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {t.already} <TextLink href="/login">{t.login}</TextLink>
        </p>
      </main>
    </div>
  );
}
