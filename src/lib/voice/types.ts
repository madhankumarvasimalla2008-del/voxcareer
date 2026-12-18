import type { SessionContext } from "./session-context";

export type Speaker = "agent" | "user";

export type TranscriptLine = { id: string; speaker: Speaker; text: string; at: number };

export type SessionStatus = "idle" | "connecting" | "connected" | "ended" | "error";

/** Normalised events — the UI only ever sees these, whether the session is live ElevenLabs or demo. */
export type VoiceEvent =
  | { type: "status"; status: SessionStatus }
  | { type: "mode"; mode: "speaking" | "listening" } // agent speaking vs. listening to the user
  | { type: "partial"; text: string } // interim user transcript
  | { type: "transcript"; line: TranscriptLine } // final line from either side
  | { type: "mic"; active: boolean } // live: SDK mute state changed
  | { type: "complete" } // interviewer ended the conversation
  | { type: "tool_result"; name: string; result: string } // full result of a server (webhook) tool call, if the agent sends it
  | { type: "error"; message: string };

export type VoiceSession = {
  kind: "live" | "demo";
  /** Mic on/off. Live: mutes the mic. Demo: on = start answering, off = submit the answer. */
  setMicActive: (active: boolean) => void;
  /** 0–1 levels for the waveform. */
  getInputLevel: () => number;
  getOutputLevel: () => number;
  /** Live only: the ElevenLabs conversation ID, used to fetch the real transcript afterwards. */
  getConversationId: () => string | null;
  end: () => Promise<void>;
};

export type StartOptions = {
  language: string;
  userName?: string;
  goal?: string;
  /** Full interview, incremental update or job search. Missing = full. */
  context?: SessionContext;
  onEvent: (e: VoiceEvent) => void;
};
