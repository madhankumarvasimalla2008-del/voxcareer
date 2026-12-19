"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, AudioLines, FileCheck2, FileText, Languages, Map, Mic, Play, ScanSearch, ServerCog, ShieldCheck, Sparkles } from "lucide-react";
import { ELEVENLABS_URL, Eyebrow, IntegrationLockup, Logo, PoweredByElevenLabs } from "@/components/brand";
import { GuestDemoButton, HeaderAccount } from "@/components/account";
import { WorkerEntry } from "@/features/worker-entry/worker-entry";
import { ThemeToggle } from "@/components/theme";
import { Waveform } from "@/components/waveform";
import { buttonVariants } from "@/components/ui/button";
import { LANGUAGES } from "@/lib/demo-data";

const fade = {
  hidden: { opacity: 0, y: 16 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: 0.08 * i, duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } }),
};

const STEPS = [
  { icon: AudioLines, title: "Talk, don't type", body: "A friendly AI interviewer asks about your studies, work and projects — in the language you think in." },
  { icon: ShieldCheck, title: "You stay in control", body: "Everything Vox extracts is marked unconfirmed until you review, edit and approve it." },
  { icon: FileCheck2, title: "Resume in minutes", body: "Pick a template, refine any line, and download a recruiter-ready PDF." },
  { icon: Map, title: "A roadmap that fits", body: "See matched roles, the skills you're missing and a week-by-week plan to close the gap." },
];

// Only what the app actually does today (see README "How a live interview flows").
const FLOW = [
  { icon: Mic, title: "Candidate speaks naturally", body: "Answer out loud in your browser. No forms, no typing.", tag: "Microphone · WebRTC" },
  { icon: AudioLines, title: "Vox conducts the conversation", body: "Vox, our AI interviewer, runs on ElevenLabs conversational AI and asks follow-up questions in real time.", tag: "ElevenLabs agent" },
  { icon: ServerCog, title: "Conversation data reaches VOXCAREER", body: "When the call ends, our server retrieves the transcript from ElevenLabs. API keys never reach your browser.", tag: "Server-side retrieval" },
  { icon: ScanSearch, title: "AI extracts evidence-backed facts", body: "Every item keeps the quote it came from and is checked against your own words. Nothing is invented.", tag: "Quote-checked" },
  { icon: FileText, title: "A professional resume is generated", body: "Confirm what's right, pick a template and download a PDF.", tag: "3 templates · PDF" },
];

export default function Landing() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-transparent bg-background/70 backdrop-blur-md">
        {/* flex-wrap + min-h: with large browser text on a phone the actions drop to a second row instead of overflowing */}
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 md:px-6">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm text-muted-foreground lg:flex">
            <a href="#how" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#voice" className="transition-colors hover:text-foreground">Voice technology</a>
            <a href="#languages" className="transition-colors hover:text-foreground">Languages</a>
            <Link href="/dashboard" className="transition-colors hover:text-foreground">Dashboard</Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <HeaderAccount />
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="grain pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
        <div className="relative mx-auto max-w-7xl px-4 pb-12 pt-20 text-center md:px-6 md:pt-28">
          <motion.div initial="hidden" animate="show" variants={fade} custom={0} className="flex justify-center">
            <PoweredByElevenLabs />
          </motion.div>
          <motion.h1 initial="hidden" animate="show" variants={fade} custom={1}
            className="mx-auto mt-8 max-w-4xl text-5xl font-medium leading-[1.02] md:text-7xl lg:text-[5.5rem]">
            Your Voice. Your Talent.{" "}
            <span className="font-heading italic font-normal text-ember">Your Opportunity.</span>
          </motion.h1>
          <motion.p initial="hidden" animate="show" variants={fade} custom={2}
            className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            Have a ten-minute conversation in your own language. VOXCAREER turns what you say into a verified
            profile, a polished resume and a roadmap to your next role.
          </motion.p>
          <motion.div initial="hidden" animate="show" variants={fade} custom={3}
            className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <GuestDemoButton size="xl" label="Try Live Demo — no sign-up" className="h-auto min-h-11 whitespace-normal py-2.5" />
            <Link href="/onboarding" className={buttonVariants({ variant: "outline", size: "xl" })}>
              Build My Resume <ArrowRight />
            </Link>
            <a href="#how" className={buttonVariants({ variant: "outline", size: "xl" })}>
              <Play className="size-3.5 fill-current" /> See How It Works
            </a>
          </motion.div>

          {/* Interactive waveform */}
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.9 }}
            className="relative mx-auto mt-16 max-w-5xl rounded-3xl border border-border bg-card/50 p-4 md:p-6">
            <div className="flex items-center justify-between px-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2"><span className="size-2 animate-pulse rounded-full bg-ember" /> Vox is listening</span>
              <span className="font-mono">00:42 · Telugu → English</span>
            </div>
            <div className="h-40 md:h-56">
              <Waveform interactive bars={96} />
            </div>
            <p className="px-2 text-left text-sm text-muted-foreground md:text-base">
              <span className="text-foreground">“I built Saathi, a voice assistant that helps farmers check crop prices in Telugu…”</span>
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-ember/15 px-2 py-0.5 align-middle text-xs text-ember-ink">
                <Sparkles className="size-3" /> Project detected
              </span>
            </p>
            <p className="mt-3 text-center text-[11px] text-muted-foreground">Move your cursor across the wave</p>
          </motion.div>
        </div>
      </section>

      <WorkerEntry />

      {/* How it works */}
      <section id="how" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 py-24 md:px-6">
        <div className="max-w-2xl">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-4 text-3xl font-medium md:text-5xl">From conversation to career plan.</h2>
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.div key={s.title} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }}
              variants={fade} custom={i} className="group bg-background p-7 transition-colors hover:bg-card">
              <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
              <s.icon className="mt-6 size-6 text-ember transition-transform group-hover:-translate-y-0.5" />
              <h3 className="mt-4 text-lg font-medium">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Voice technology: ElevenLabs integration */}
      <section id="voice" aria-labelledby="voice-title" className="scroll-mt-20 border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-24 md:px-6">
          <div className="grid items-end gap-10 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <Eyebrow>Voice technology</Eyebrow>
              <h2 id="voice-title" className="mt-4 max-w-3xl text-3xl font-medium md:text-5xl">
                Voice technology that gives <span className="font-heading italic font-normal text-ember">every talent a voice.</span>
              </h2>
              <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
                Powered by ElevenLabs conversational AI, VOXCAREER enables natural voice-driven career discovery and helps
                candidates express their real abilities.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-6">
              <IntegrationLockup />
              <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                Live interviews run on ElevenLabs conversational AI. VOXCAREER is an independent product, not affiliated
                with or endorsed by ElevenLabs.{" "}
                <a href={ELEVENLABS_URL} target="_blank" rel="noopener noreferrer" className="text-foreground underline-offset-4 hover:underline">
                  elevenlabs.io<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            </div>
          </div>

          <ol className="relative mt-14 grid gap-4 lg:grid-cols-5">
            {/* connector line behind the step numbers (desktop) */}
            <span aria-hidden className="absolute left-[10%] right-[10%] top-[2.375rem] hidden h-px bg-border lg:block" />
            {FLOW.map((s, i) => (
              <motion.li key={s.title} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
                variants={fade} custom={i} className="relative flex gap-4 rounded-2xl border border-border bg-card p-5 lg:flex-col lg:gap-0">
                <span className="relative grid size-9 shrink-0 place-items-center rounded-full border border-border bg-background">
                  <s.icon className={i === 1 ? "size-4 text-ember" : "size-4 text-foreground"} aria-hidden />
                </span>
                <div className="lg:mt-5">
                  <p className="font-mono text-[11px] text-muted-foreground">Step {i + 1}</p>
                  <h3 className="mt-1 font-medium leading-snug">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                  <span className="mt-4 inline-block rounded-full bg-secondary px-2.5 py-1 text-[11px] text-muted-foreground">{s.tag}</span>
                </div>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      {/* Languages */}
      <section id="languages" className="border-y border-border bg-card/40">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-20 md:grid-cols-[1fr_1.3fr] md:px-6">
          <div>
            <Languages className="size-6 text-ember" />
            <h2 className="mt-4 text-3xl font-medium md:text-4xl">
              Speak the language <span className="font-heading italic font-normal">you think in.</span>
            </h2>
            <p className="mt-4 text-muted-foreground">
              Your resume comes out in polished English (or any language you choose), no matter how you tell your story.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map((l) => (
              <span key={l.code} className="rounded-full border border-border bg-background px-4 py-2 text-sm transition-colors hover:border-ember/50">
                {l.native} <span className="text-muted-foreground">· {l.label}</span>
              </span>
            ))}
            <span className="rounded-full px-4 py-2 text-sm text-muted-foreground">+ 20 more</span>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto w-full max-w-7xl px-4 py-24 text-center md:px-6">
        <h2 className="mx-auto max-w-2xl text-3xl font-medium md:text-5xl">Your next opportunity starts with a conversation.</h2>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <GuestDemoButton size="xl" label="Try Live Demo" />
          <Link href="/onboarding" className={buttonVariants({ variant: "outline", size: "xl" })}>
            Build My Resume <ArrowRight />
          </Link>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground md:flex-row md:px-6">
          <Logo />
          <div className="flex flex-col items-center gap-2 md:items-end">
            <PoweredByElevenLabs />
            <p className="text-xs">© 2026 VOXCAREER · Independent product, not affiliated with ElevenLabs.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
