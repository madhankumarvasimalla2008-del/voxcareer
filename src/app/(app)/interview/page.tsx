"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ConversationProvider } from "@elevenlabs/react";
import { AlertCircle, Check, FlaskConical, Globe, Loader2, Mic, MicOff, PhoneOff, RotateCcw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Waveform } from "@/components/waveform";
import { Button } from "@/components/ui/button";
import { INTERVIEW_QUESTIONS, languageLabel } from "@/lib/demo-data";
import { useCareer } from "@/lib/store";
import { FOCUS, isFocus, type Focus } from "@/features/profile-update/fields";
import { useProfileUpdate } from "@/features/profile-update/use-profile-update";
import { contextFor } from "@/lib/voice/session-context";
import { cn } from "@/lib/utils";
import type { SessionStatus, TranscriptLine, VoiceEvent, VoiceSession } from "@/lib/voice/types";
import { useLiveVoice } from "@/lib/voice/use-live-voice";
import { demoProfile, endVoiceSession, ExtractionError, extractLiveProfile, startVoiceSession } from "@/lib/voice/voice-service";
import { acceptLiveProfile } from "@/lib/persist";

const UPDATE_STEPS = ["Retrieving your transcript from ElevenLabs", "Finding what's new in your own words", "Comparing it with your saved profile", "Preparing changes for you to check"];
const GEN_STEPS = ["Retrieving your transcript from ElevenLabs", "Extracting facts with supporting quotes", "Checking quotes against your own words", "Preparing your profile for review"];

export default function Interview() {
  return (
    <ConversationProvider>
      <Suspense>{/* useSearchParams (?focus=) is runtime data */}
        <InterviewWorkspace />
      </Suspense>
    </ConversationProvider>
  );
}

function InterviewWorkspace() {
  const router = useRouter();
  const { prefs, update, pendingConversationId, profile, recordInterview } = useCareer();
  // A saved profile exists: every new talk is an incremental update that is merged only after review.
  const updateMode = !!profile;
  const { profileUpdate, run: runUpdate } = useProfileUpdate();
  const params = useSearchParams();
  const [focus, setFocus] = useState<Focus>(() => (isFocus(params.get("focus")) ? (params.get("focus") as Focus) : "skill"));
  const steps = updateMode ? UPDATE_STEPS : GEN_STEPS;
  const startLive = useLiveVoice();
  const generating = useRef(false);
  const session = useRef<VoiceSession | null>(null);
  const linesRef = useRef<TranscriptLine[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<SessionStatus>("idle");
  const [mode, setMode] = useState<"speaking" | "listening">("listening");
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [partial, setPartial] = useState("");
  const [mic, setMic] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<"live" | "demo" | null>(null);
  const [genStep, setGenStep] = useState(-1); // -1 = not generating
  const [elapsed, setElapsed] = useState(0);

  const agentLines = lines.filter((l) => l.speaker === "agent");
  const currentQuestion = agentLines.at(-1)?.text;
  const total = kind === "demo" ? INTERVIEW_QUESTIONS.length : null;
  const answered = lines.filter((l) => l.speaker === "user").length;

  /** Live: real transcript → LLM extraction on the server. Demo: labelled sample profile, no extraction. */
  const generate = useCallback(async (sessionKind: "live" | "demo", conversationId: string | null) => {
    if (generating.current) return;
    if (updateMode) {
      if (sessionKind === "demo") {
        setStatus("idle");
        setError("Demo mode has no real transcript, so it can't update your profile. Nothing was changed.");
        return;
      }
      if (!conversationId) {
        setStatus("idle");
        setError("The voice session never connected, so there's nothing to add. Your profile has not changed.");
        return;
      }
      generating.current = true;
      setError(null);
      setGenStep(0);
      const ticker = setInterval(() => setGenStep((s) => Math.min(s + 1, UPDATE_STEPS.length - 1)), 2500);
      try {
        const outcome = await runUpdate(conversationId, focus);
        if (outcome === "review") {
          toast.success("Vox heard some changes. Check them before anything is saved.");
          router.push("/profile");
          return;
        }
        setStatus("idle");
        setError(outcome === "empty"
          ? "Vox didn't hear anything new to add, so your profile has not changed."
          : "We couldn't process your talk. Your profile has not changed. You can try again.");
      } finally {
        setGenStep(-1);
        clearInterval(ticker);
        generating.current = false;
      }
      return;
    }
    if (sessionKind === "demo") {
      update({ profile: demoProfile(), transcript: linesRef.current });
      toast("Demo mode: showing a sample profile", { description: "It isn't built from your answers. Connect ElevenLabs for a real profile." });
      router.push("/profile");
      return;
    }
    if (!conversationId) {
      setStatus("idle");
      setError("The voice session never connected, so there's no transcript to build a profile from.");
      return;
    }
    generating.current = true;
    setError(null);
    setGenStep(0);
    update({ pendingConversationId: conversationId }); // survives a reload or failure, so the user can retry
    const ticker = setInterval(() => setGenStep((s) => Math.min(s + 1, GEN_STEPS.length - 1)), 2500);
    try {
      const { profile, transcript } = await extractLiveProfile(conversationId);
      update((s) => acceptLiveProfile(s, conversationId, profile, transcript)); // once per conversation
      void recordInterview(conversationId, transcript); // interview history (one entry per conversation)
      toast.success("Profile built from your interview. Review what Vox found.");
      router.push("/profile");
    } catch (e) {
      if (e instanceof ExtractionError && e.transcript) {
        update({ pendingTranscript: e.transcript });
        void recordInterview(conversationId, e.transcript); // the user's words are kept even though extraction failed
      }
      setGenStep(-1);
      setStatus("idle");
      setError(e instanceof Error ? e.message : "Something went wrong generating your profile.");
    } finally {
      clearInterval(ticker);
      generating.current = false;
    }
  }, [router, update, updateMode, runUpdate, focus, recordInterview]);

  const onEvent = useCallback((e: VoiceEvent) => {
    switch (e.type) {
      case "status": setStatus(e.status); break;
      case "mode":
        setMode(e.mode);
        if (e.mode === "speaking") setMic((m) => (session.current?.kind === "live" ? m : false));
        break;
      case "partial": setPartial(e.text); break;
      case "mic": setMic(e.active); break;
      case "transcript":
        linesRef.current = [...linesRef.current, e.line];
        setLines(linesRef.current);
        if (e.line.speaker === "user") setError(null);
        break;
      case "error":
        setError(e.message);
        setMic(false);
        break;
      case "complete": {
        const s = session.current;
        session.current = null;
        void s?.end();
        if (s) void generate(s.kind, s.getConversationId());
        break;
      }
    }
  }, [generate]);

  const start = async () => {
    setError(null);
    linesRef.current = [];
    setLines([]);
    setElapsed(0);
    try {
      const s = await startVoiceSession({ language: prefs.language, userName: prefs.name, goal: prefs.goal, context: contextFor(updateMode, focus), onEvent }, startLive);
      session.current = s;
      setKind(s.kind);
      if (s.kind === "live") setMic(true);
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not start the voice session.");
    }
  };

  const toggleMic = useCallback(() => {
    if (!session.current || status !== "connected") return;
    if (kind === "demo" && mode === "speaking") return;
    const next = !mic;
    session.current.setMicActive(next);
    setMic(next);
    if (next) setError(null);
  }, [kind, mic, mode, status]);

  const endConversation = async () => {
    const s = session.current;
    const conversationId = s?.getConversationId() ?? null; // capture before the session closes
    session.current = null;
    await endVoiceSession(s);
    setMic(false);
    setPartial("");
    if (s?.kind === "live") void generate("live", conversationId);
    else if (linesRef.current.some((l) => l.speaker === "user")) void generate("demo", null);
    else setStatus("idle");
  };

  // Cleanup on leave
  useEffect(() => () => void session.current?.end(), []);

  // Timer
  useEffect(() => {
    if (status !== "connected") return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  // Space bar toggles the mic
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        toggleMic();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleMic]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [lines, partial]);

  const speaking = status === "connected" && mode === "speaking";
  const recording = status === "connected" && mic && !speaking;
  const level = () => (speaking ? session.current?.getOutputLevel() ?? 0 : session.current?.getInputLevel() ?? 0);
  const mmss = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  const stateLabel =
    status === "connecting" ? "Connecting to Vox…"
    : speaking ? "Vox is speaking"
    : recording ? (kind === "demo" ? "Listening — tap when you're done" : "Listening")
    : kind === "live" ? "Microphone muted" : "Tap the mic to answer";

  return (
    <div className="relative">
      {/* Session bar */}
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs",
          status === "connected" ? "border-ember/40 text-ember" : "border-border text-muted-foreground")}>
          <span className={cn("size-1.5 rounded-full", status === "connected" ? "animate-pulse bg-ember" : "bg-muted-foreground")} />
          {status === "connected" ? (kind === "live" ? "Live · ElevenLabs" : "Demo mode · scripted interviewer") : status === "connecting" ? "Connecting" : "Not started"}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
          <Globe className="size-3.5" /> {languageLabel(prefs.language)}
        </span>
        {status === "connected" && <span className="font-mono text-xs tabular-nums text-muted-foreground">{mmss}</span>}
        <div className="ml-auto">
          {status === "connected" && (
            <Button variant="destructive" size="lg" className="rounded-full px-4" onClick={endConversation}>
              <PhoneOff /> End conversation
            </Button>
          )}
        </div>
      </div>

      {kind === "demo" && status !== "idle" && (
        <p role="note" className="mt-4 flex items-start gap-2 rounded-xl border border-dashed border-ember/40 bg-ember/[0.04] px-4 py-3 text-sm">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-ember" />
          <span><span className="font-medium">Demo mode.</span> <span className="text-muted-foreground">ElevenLabs isn&apos;t configured on the server, so this is a scripted interviewer and you&apos;ll get a sample profile, not one built from your answers.</span></span>
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Stage */}
        <section className="relative flex min-h-[560px] flex-col overflow-hidden rounded-3xl border border-border bg-card">
          <div className="grain pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />

          {status === "idle" || status === "error" ? (
            <div className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
              <div className="h-24 w-full max-w-md opacity-70"><Waveform bars={48} /></div>
              {updateMode ? (
                <>
                  <h1 className="mt-8 text-3xl font-medium md:text-4xl">Update your profile</h1>
                  <p className="mt-3 max-w-md text-muted-foreground">
                    Your saved profile stays. Tell Vox only what is new or wrong. <strong className="text-foreground">Nothing changes until you say yes.</strong>
                  </p>
                  <fieldset className="mt-6 min-w-0 max-w-xl">
                    <legend className="mb-2 text-sm font-medium">What do you want to add or fix?</legend>
                    <div className="flex flex-wrap justify-center gap-2">
                      {FOCUS.map((f) => (
                        <button key={f.id} type="button" aria-pressed={focus === f.id} onClick={() => setFocus(f.id)}
                          className={cn("h-11 rounded-full border px-4 text-sm transition-colors",
                            focus === f.id ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground/30")}>
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <p className="mt-4 max-w-md text-sm text-muted-foreground">
                    Vox may start with its usual questions. Just say what you want to add or fix, then end the talk.
                  </p>
                  <Button variant="ember" size="xl" className="mt-6" onClick={start}>
                    <Mic /> Start talking to Vox
                  </Button>
                  {profileUpdate && profileUpdate.status !== "review" && (
                    <Button variant="outline" size="lg" className="mt-3" onClick={() => void generate("live", profileUpdate.conversationId)}>
                      <RotateCcw /> Try processing my last update again
                    </Button>
                  )}
                </>
              ) : (
              <>
              <h1 className="mt-8 text-3xl font-medium md:text-4xl">
                Ready when you are{prefs.name ? `, ${prefs.name}` : ""}.
              </h1>
              <p className="mt-3 max-w-md text-muted-foreground">
                Vox will ask one short question at a time in {languageLabel(prefs.language)}. Speak naturally — nothing is added to your profile until you confirm it.
              </p>
              <Button variant="ember" size="xl" className="mt-8" onClick={start}>
                <Mic /> Start interview
              </Button>
              </>
              )}
              {!updateMode && pendingConversationId && (
                <Button variant="outline" size="lg" className="mt-3" onClick={() => void generate("live", pendingConversationId)}>
                  <RotateCcw /> Retry building my profile from the last interview
                </Button>
              )}
              <p className="mt-4 text-xs text-muted-foreground">We&apos;ll ask for microphone access. Audio is never stored without your consent.</p>
            </div>
          ) : (
            <div className="relative flex flex-1 flex-col px-6 py-8 md:px-10">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{currentQuestion ? `Question ${Math.max(1, agentLines.length)}${total ? ` of ${total}` : ""}` : "Starting"}</span>
                {total && (
                  <div className="flex gap-1">
                    {Array.from({ length: total }, (_, i) => (
                      <span key={i} className={cn("h-1 w-6 rounded-full transition-colors", i < answered ? "bg-ember" : i === answered ? "bg-foreground/40" : "bg-secondary")} />
                    ))}
                  </div>
                )}
              </div>

              <AnimatePresence mode="wait">
                <motion.h2 key={currentQuestion ?? "loading"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.4 }}
                  className="mx-auto mt-8 max-w-2xl text-center font-heading text-3xl leading-tight md:text-[2.6rem]">
                  {currentQuestion ?? <span className="text-muted-foreground">Connecting to your interviewer…</span>}
                </motion.h2>
              </AnimatePresence>

              <div className="relative mt-auto h-44 md:h-56">
                <Waveform getLevel={level} bars={72} color={speaking ? "--ember" : recording ? "--foreground" : "--muted-foreground"} />
              </div>

              {/* Mic */}
              <div className="flex flex-col items-center">
                <div className="relative grid place-items-center">
                  {recording && [0, 1, 2].map((i) => (
                    <motion.span key={i} className="absolute size-20 rounded-full border border-ember/50"
                      initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 2.1, opacity: 0 }}
                      transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7, ease: "easeOut" }} />
                  ))}
                  <motion.button
                    onClick={toggleMic}
                    whileTap={{ scale: 0.94 }}
                    disabled={status !== "connected" || (kind === "demo" && speaking)}
                    aria-pressed={mic}
                    aria-label={mic ? "Stop recording" : "Start recording"}
                    className={cn("relative grid size-20 place-items-center rounded-full transition-colors focus-visible:outline-offset-4 disabled:opacity-40",
                      recording ? "bg-ember text-ember-foreground shadow-[0_0_60px_-10px_var(--ember)]" : "bg-foreground text-background hover:bg-foreground/90")}>
                    {status === "connecting" ? <Loader2 className="size-7 animate-spin" /> : mic || kind === "demo" ? <Mic className="size-7" /> : <MicOff className="size-7" />}
                  </motion.button>
                </div>
                <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">{stateLabel}</p>
                <p className="mt-1 hidden text-[11px] text-muted-foreground/60 md:block">Press Space to toggle</p>
              </div>

              {/* Live transcript */}
              <div className="mx-auto mt-6 min-h-12 max-w-2xl text-center text-lg" aria-live="polite">
                {partial ? (
                  <p>{partial}<span className="ml-0.5 inline-block h-5 w-0.5 animate-pulse bg-ember align-middle" /></p>
                ) : recording ? (
                  <p className="text-muted-foreground">Start speaking…</p>
                ) : null}
              </div>
            </div>
          )}

          <AnimatePresence>
            {error && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert"
                className="absolute inset-x-4 top-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-background/95 p-3 text-sm backdrop-blur">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <p className="flex-1">{error}</p>
                <button onClick={() => setError(null)} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Conversation panel */}
        <aside className="flex max-h-[640px] min-h-[320px] flex-col rounded-3xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="text-sm font-medium">Conversation</h2>
            <span className="text-xs text-muted-foreground">{lines.length} messages</span>
          </div>
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
            {lines.length === 0 && !partial && (
              <div className="grid h-full place-items-center text-center text-sm text-muted-foreground">
                <div>
                  <Sparkles className="mx-auto mb-3 size-5 text-ember" />
                  Your transcript will appear here as you talk.
                </div>
              </div>
            )}
            {lines.map((l) => (
              <motion.div key={l.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                className={cn("flex flex-col gap-1", l.speaker === "user" && "items-end")}>
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{l.speaker === "agent" ? "Vox" : prefs.name || "You"}</span>
                <p className={cn("max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                  l.speaker === "agent" ? "rounded-tl-sm bg-secondary" : "rounded-tr-sm bg-ember/15 text-foreground")}>
                  {l.text}
                </p>
              </motion.div>
            ))}
            {partial && (
              <div className="flex flex-col items-end gap-1">
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Transcribing…</span>
                <p className="max-w-[90%] rounded-2xl rounded-tr-sm border border-dashed border-ember/40 px-4 py-2.5 text-sm text-muted-foreground">{partial}</p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Generating overlay */}
      <AnimatePresence>
        {genStep >= 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-background/90 px-4 backdrop-blur-md" role="status">
            <div className="w-full max-w-sm">
              <div className="h-16"><Waveform getLevel={() => 0.5} bars={36} /></div>
              <h2 className="mt-6 text-center text-2xl font-medium">{updateMode ? "Checking what's new" : "Building your profile"}</h2>
              <ul className="mt-8 space-y-3">
                {steps.map((s, i) => (
                  <li key={s} className={cn("flex items-center gap-3 text-sm transition-colors", i <= genStep ? "text-foreground" : "text-muted-foreground/50")}>
                    {i < genStep ? <Check className="size-4 text-success" /> : i === genStep ? <Loader2 className="size-4 animate-spin text-ember" /> : <span className="size-4 rounded-full border border-border" />}
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
