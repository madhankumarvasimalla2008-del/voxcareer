"use client";

import { useCareer } from "@/lib/store";
import { ExtractionError, extractProfileUpdate } from "@/lib/voice/voice-service";
import type { Focus } from "./fields";
import { applyDecisions, existingRefs, needsDecision, propose, type Decision, type PendingUpdate } from "./merge";

export function useProfileUpdate() {
  const { profile, jobPrefs, profileUpdate, profileUndo, update } = useCareer();

  /** Extract → propose. Any failure leaves the profile exactly as it was and keeps the talk for retry. */
  const run = async (conversationId: string, focus: Focus): Promise<"review" | "empty" | "failed"> => {
    if (!profile) return "failed";
    update({ profileUpdate: { conversationId, focus, status: "extracting", proposals: [], decisions: {} } });
    // A duplicate or stale response only lands while this exact talk is still extracting, so it can't clobber a newer one.
    const settle = (next: PendingUpdate | null) =>
      update((s) => (s.profileUpdate?.conversationId === conversationId && s.profileUpdate.status === "extracting" ? { profileUpdate: next } : {}));
    try {
      const { update: result } = await extractProfileUpdate(conversationId, focus, existingRefs(profile));
      // The user is on the processing screen meanwhile, so `profile` is the profile the changes are proposed against.
      const proposals = propose(profile, jobPrefs, result);
      if (!proposals.length) {
        settle(null);
        return "empty";
      }
      const decisions = Object.fromEntries(proposals.filter((c) => !needsDecision(c)).map((c) => [c.id, "reject" as Decision]));
      settle({ conversationId, focus, status: "review", proposals, decisions });
      return "review";
    } catch (e) {
      const error = e instanceof Error ? e.message : "Couldn't process your talk with Vox.";
      if (e instanceof ExtractionError && e.transcript) update({ pendingTranscript: e.transcript });
      settle({ conversationId, focus, status: "failed", error, proposals: [], decisions: {} });
      return "failed";
    }
  };

  const decide = (id: string, d: Decision) =>
    update((s) => (s.profileUpdate ? { profileUpdate: { ...s.profileUpdate, decisions: { ...s.profileUpdate.decisions, [id]: d } } } : {}));

  /** Applies confirmed changes only, after snapshotting the current profile for undo. */
  const apply = () =>
    update((s) => {
      if (!s.profile || !s.profileUpdate) return {};
      const { proposals, decisions } = s.profileUpdate;
      const changes = proposals.filter((c) => decisions[c.id] === "confirm").length;
      if (!changes) return { profileUpdate: null };
      const next = applyDecisions(s.profile, s.jobPrefs, proposals, decisions);
      return {
        profile: next.profile, jobPrefs: next.jobPrefs, profileUpdate: null,
        profileUndo: { profile: s.profile, jobPrefs: s.jobPrefs, at: new Date().toISOString(), changes },
      };
    });

  const undo = () => update((s) => (s.profileUndo ? { profile: s.profileUndo.profile, jobPrefs: s.profileUndo.jobPrefs, profileUndo: null } : {}));
  const discard = () => update({ profileUpdate: null });
  const dismissUndo = () => update({ profileUndo: null });

  return { profileUpdate, profileUndo, run, decide, apply, undo, discard, dismissUndo };
}
