"use client";

import { CLOSING_LINE, DEMO_ANSWERS, INTERVIEW_QUESTIONS } from "../demo-data";
import type { StartOptions, VoiceSession } from "./types";

const id = () => Math.random().toString(36).slice(2, 10);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

/**
 * Scripted interviewer for demos without an ElevenLabs agent.
 * Uses the real mic (level meter) and browser speech recognition when available,
 * otherwise "types" a sample answer so the flow always works on stage.
 */
export async function startDemoSession({ language, onEvent: emit }: StartOptions): Promise<VoiceSession> {
  let q = 0;
  let ended = false;
  let speakingUntil = 0;
  let answer = "";
  let micActive = false;
  let simTimer: ReturnType<typeof setInterval> | null = null;
  let recognition: Recognition | null = null;

  // Mic level meter (optional — permission may be denied).
  let analyser: AnalyserNode | null = null;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(analyser);
  } catch {
    emit({ type: "error", message: "Microphone unavailable — running a simulated answer instead." });
  }
  const buf = new Uint8Array(128);

  const SR =
    (window as unknown as { SpeechRecognition?: new () => Recognition }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;

  async function say(text: string) {
    emit({ type: "mode", mode: "speaking" });
    emit({ type: "transcript", line: { id: id(), speaker: "agent", text, at: Date.now() } });
    const ms = Math.min(5000, 900 + text.length * 38);
    speakingUntil = Date.now() + ms;
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = language;
      u.rate = 1.05;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
    await sleep(ms);
    if (!ended) emit({ type: "mode", mode: "listening" });
  }

  function startAnswer() {
    answer = "";
    if (SR && stream) {
      recognition = new SR();
      recognition.lang = language;
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.onresult = (e) => {
        answer = Array.from(e.results, (r) => r[0].transcript).join(" ");
        emit({ type: "partial", text: answer });
      };
      recognition.onerror = () => simulate(); // e.g. offline / unsupported language
      recognition.start();
    } else simulate();
  }

  function simulate() {
    recognition = null;
    const words = (DEMO_ANSWERS[q] ?? "That's all from me.").split(" ");
    let i = 0;
    simTimer = setInterval(() => {
      answer = words.slice(0, ++i).join(" ");
      emit({ type: "partial", text: answer });
      if (i >= words.length) {
        clearInterval(simTimer!);
        simTimer = null;
        setTimeout(() => micActive && session.setMicActive(false), 500);
      }
    }, 170);
  }

  async function submitAnswer() {
    recognition?.stop();
    if (simTimer) clearInterval(simTimer);
    simTimer = null;
    await sleep(250); // let the last recognition result land
    if (!answer.trim()) {
      emit({ type: "partial", text: "" });
      emit({ type: "error", message: "Didn't catch that — tap the mic and try again." });
      return;
    }
    emit({ type: "partial", text: "" });
    emit({ type: "transcript", line: { id: id(), speaker: "user", text: answer.trim(), at: Date.now() } });
    q++;
    if (q < INTERVIEW_QUESTIONS.length) await say(INTERVIEW_QUESTIONS[q]);
    else {
      await say(CLOSING_LINE);
      emit({ type: "complete" });
    }
  }

  const session: VoiceSession = {
    kind: "demo",
    setMicActive(active) {
      if (ended || active === micActive || Date.now() < speakingUntil) return;
      micActive = active;
      if (active) startAnswer();
      else void submitAnswer();
    },
    getInputLevel() {
      if (!micActive) return 0;
      if (!analyser) return 0.25 + Math.random() * 0.35; // simulated voice
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      return Math.min(1, Math.sqrt(sum / buf.length) * 4);
    },
    getOutputLevel() {
      if (Date.now() >= speakingUntil) return 0;
      const t = Date.now() / 140;
      return 0.35 + 0.3 * Math.abs(Math.sin(t) * Math.sin(t * 0.37));
    },
    getConversationId: () => null,
    async end() {
      ended = true;
      micActive = false;
      recognition?.stop();
      if (simTimer) clearInterval(simTimer);
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      stream?.getTracks().forEach((t) => t.stop());
      await ctx?.close();
      emit({ type: "status", status: "ended" });
    },
  };

  await sleep(700);
  emit({ type: "status", status: "connected" });
  void say(INTERVIEW_QUESTIONS[0]);
  return session;
}
