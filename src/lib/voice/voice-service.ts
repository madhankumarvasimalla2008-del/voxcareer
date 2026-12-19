"use client";

import { DEMO_PROFILE } from "../demo-data";
import { LIST_SECTIONS, type Profile } from "../types";
import { startDemoSession } from "./demo-session";
import type { ExistingRef, Focus } from "@/features/profile-update/fields";
import type { UpdateResult } from "@/features/profile-update/merge";
import type { StartOptions, TranscriptLine, VoiceEvent, VoiceSession } from "./types";

const lineId = () => Math.random().toString(36).slice(2, 10);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type LiveStarter = (opts: StartOptions, conversationToken: string) => VoiceSession;

/**
 * Start a voice interview. The server exchanges its ElevenLabs key for a WebRTC conversation token
 * (the key never reaches the browser). Only when the server has no credentials at all does this
 * fall back to the scripted demo interviewer, which the UI labels as demo.
 */
export async function startVoiceSession(opts: StartOptions, startLive: LiveStarter): Promise<VoiceSession> {
  opts.onEvent({ type: "status", status: "connecting" });
  let res: Response;
  try {
    res = await fetch("/api/voice/session", { method: "POST" });
  } catch {
    throw new Error("Can't reach the VOXCAREER server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Couldn't start the voice session.");
  if (data?.mode !== "live") {
    // The scripted demo interviewer only knows the profile interview, so job search never falls back to it.
    if (opts.context?.mode === "job_search") throw new Error("Voice isn't set up on this server. You can choose with the buttons instead.");
    return startDemoSession(opts);
  }

  await ensureMicrophone();
  return startLive(opts, data.conversationToken);
}

/** Ask for the mic up front so a denial gets a clear message instead of a failed connection. */
async function ensureMicrophone() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    throw new Error(
      name === "NotAllowedError" || name === "SecurityError"
        ? "Microphone access is blocked. Allow it in your browser's site settings, then start again."
        : name === "NotFoundError"
          ? "No microphone found. Connect one and start again."
          : "Couldn't open your microphone. Check it isn't in use by another app.",
    );
  }
}

/** Turn a raw transcript message into a normalised transcript event. */
export function handleTranscript(speaker: TranscriptLine["speaker"], text: string): VoiceEvent {
  return { type: "transcript", line: { id: lineId(), speaker, text: text.trim(), at: Date.now() } };
}

export async function endVoiceSession(session: VoiceSession | null) {
  await session?.end();
}

/**
 * Live mode: send the conversation ID to the server, which reads the real transcript from ElevenLabs
 * and extracts an evidence-backed profile. Retries while ElevenLabs is still processing the call.
 */
export async function extractLiveProfile(conversationId: string): Promise<{ profile: Profile; transcript: TranscriptLine[] }> {
  return postProfile({ conversationId });
}

/** "Tell Vox" update: only new facts and corrections come back. The caller proposes, the user confirms. */
export async function extractProfileUpdate(conversationId: string, focus: Focus, existing: ExistingRef[]): Promise<{ update: UpdateResult; transcript: TranscriptLine[] }> {
  return postProfile({ conversationId, mode: "update", focus, existing });
}

export class ExtractionError extends Error {
  constructor(message: string, readonly transcript: TranscriptLine[] | null) {
    super(message);
  }
}

async function postProfile<T>(payload: object): Promise<T> {
  for (let attempt = 0; attempt < 20; attempt++) {
    let res: Response | null = null;
    try {
      res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      /* network blip: retry */
    }
    if (!res || res.status === 202) {
      await sleep(Math.min(2000 + attempt * 500, 5000));
      continue;
    }
    const data = await res.json().catch(() => null);
    // The server returns the transcript with extraction errors so it's never lost when every AI provider fails.
    if (!res.ok) throw new ExtractionError(data?.error ?? "Profile extraction failed.", Array.isArray(data?.transcript) ? data.transcript : null);
    return data;
  }
  throw new Error("ElevenLabs is still processing your transcript. Your interview is saved, so retry in a minute.");
}

/** Demo mode only: the built-in sample profile, labelled as demo and fully unconfirmed. Never used for live interviews. */
export function demoProfile(): Profile {
  const p = structuredClone(DEMO_PROFILE);
  p.personal.confirmed = false;
  for (const k of LIST_SECTIONS) (p[k] as { confirmed: boolean }[]).forEach((i) => (i.confirmed = false));
  return p;
}
