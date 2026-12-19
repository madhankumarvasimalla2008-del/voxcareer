// Pure helpers behind the client store, kept React-free so scripts/check-profile-route.ts can test them.
import type { Profile } from "./types";
import type { TranscriptLine } from "./voice/types";

/** Writes the state. false = the browser refused (quota full, storage disabled); the previously saved copy stays intact. */
export function saveState(storage: Pick<Storage, "setItem">, key: string, state: unknown): boolean {
  try {
    storage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Applies an extracted profile only while its conversation is still the pending one. A duplicate or stale
 * response (second tab, late retry) is ignored, so it can't overwrite a profile the user has since reviewed.
 */
export function acceptLiveProfile(s: { pendingConversationId: string | null }, conversationId: string, profile: Profile, transcript: TranscriptLine[]) {
  return s.pendingConversationId === conversationId ? { profile, transcript, pendingConversationId: null, pendingTranscript: null } : {};
}
