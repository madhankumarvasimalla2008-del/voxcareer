"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  useConversation,
  useConversationControls,
  useConversationInput,
  useConversationMode,
  useConversationStatus,
  type Language,
} from "@elevenlabs/react";
import type { SessionStatus, StartOptions, VoiceEvent, VoiceSession } from "./types";
import { handleTranscript } from "./voice-service";
import { sessionVariables } from "./session-context";

const STATUS: Record<string, SessionStatus> = { connecting: "connecting", connected: "connected", disconnected: "ended", error: "error" };

const safe = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback; // SDK throws when no session is active
  }
};

/**
 * Live ElevenLabs session via the React SDK (must render inside <ConversationProvider>).
 * SDK state (status, mode, mute) and callbacks (messages, errors, disconnects) are mapped onto the
 * app's VoiceEvents, so the interview UI is driven by the real agent, never by simulation.
 * Returns `start(opts, conversationToken)`; the token comes from POST /api/voice/session (WebRTC).
 */
export function useLiveVoice() {
  const emitRef = useRef<(e: VoiceEvent) => void>(() => {});
  const active = useRef(false);
  const conversationId = useRef<string | null>(null);
  const emit = (e: VoiceEvent) => active.current && emitRef.current(e);

  const { startSession } = useConversation({
    onConnect: ({ conversationId: id }) => { conversationId.current = id; },
    onMessage: ({ message, role }) => { if (message.trim()) emit(handleTranscript(role === "agent" ? "agent" : "user", message)); },
    // Needs the agent's "agent_tool_response" client event; only the full-payload variant carries the result.
    onAgentToolResponse: (r) => {
      if ("full_tool_result" in r && !r.is_error) emit({ type: "tool_result", name: r.tool_name, result: r.full_tool_result });
    },
    onError: (message) => emit({ type: "error", message: `Voice session error: ${message}` }),
    onDisconnect: (d) => {
      if (d.reason === "error") emit({ type: "error", message: `Connection lost: ${d.message}. Your transcript so far is kept by ElevenLabs.` });
      if (d.reason === "agent") emit({ type: "complete" }); // Vox wrapped up the interview
    },
  });
  const controls = useConversationControls();
  const { status } = useConversationStatus();
  const { mode } = useConversationMode();
  const { isMuted, setMuted } = useConversationInput();

  useEffect(() => {
    if (!active.current) return;
    emitRef.current({ type: "status", status: STATUS[status] ?? "error" });
    if (status === "disconnected" || status === "error") active.current = false;
  }, [status]);

  useEffect(() => {
    if (active.current && status === "connected") emitRef.current({ type: "mode", mode });
  }, [mode, status]);

  useEffect(() => {
    if (active.current) emitRef.current({ type: "mic", active: !isMuted });
  }, [isMuted]);

  return useCallback(
    (opts: StartOptions, conversationToken: string): VoiceSession => {
      emitRef.current = opts.onEvent;
      conversationId.current = null;
      active.current = true;
      startSession({
        conversationToken,
        connectionType: "webrtc",
        // English is the agent default; other languages need "language" overrides enabled on the agent.
        ...(opts.language !== "en" && { overrides: { agent: { language: opts.language as Language } } }),
        // Mode, focus and greeting are allow-listed strings (session-context.ts); first_message overrides are
        // disabled on the agent, so the greeting travels as a dynamic variable the agent's first message uses.
        dynamicVariables: { user_name: opts.userName ?? "", career_goal: opts.goal ?? "", ...sessionVariables(opts.context) },
      });
      return {
        kind: "live",
        setMicActive: (on) => safe(() => setMuted(!on), undefined),
        getInputLevel: () => safe(controls.getInputVolume, 0),
        getOutputLevel: () => safe(controls.getOutputVolume, 0),
        getConversationId: () => conversationId.current ?? (safe(controls.getId, "") || null),
        end: async () => controls.endSession(),
      };
    },
    [startSession, controls, setMuted],
  );
}
