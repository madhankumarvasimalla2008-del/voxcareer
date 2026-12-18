"use client";

import { AlertCircle, Check, CircleCheck, Loader2, RotateCcw, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Evidence, ListSection } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FOCUS } from "./fields";
import { label, needsDecision, type Decision, type Proposal } from "./merge";
import { useProfileUpdate } from "./use-profile-update";

const SECTION: Record<ListSection | "personal", string> = {
  personal: "personal details", skills: "skill", experience: "work experience", education: "education", projects: "project",
  achievements: "achievement", certifications: "certificate", interests: "career interest",
};
const PREF: Record<string, string> = { location: "Where you want to work", employment_type: "Type of work you want" };
const PREF_VALUE: Record<string, string> = { full_time: "Full-time", part_time: "Part-time", contract: "Contract", "": "Not set" };

function Quote({ evidence }: { evidence?: Evidence }) {
  if (!evidence) return null;
  return evidence.source_quote && evidence.evidence_status !== "unconfirmed"
    ? <p className="text-sm text-muted-foreground">You said: <q className="italic">{evidence.source_quote}</q></p>
    : <p className="text-sm text-warning">We couldn&apos;t find your exact words for this. Please check it carefully.</p>;
}

function Row({ c, decision, onDecide }: { c: Proposal; decision?: Decision; onDecide: (d: Decision) => void }) {
  const [yes, no] =
    c.kind === "add" ? ["Yes, add it", "No"]
    : c.kind === "duplicate" ? ["Add the new details", "Keep as it is"]
    : ["Yes, change it", "No, keep the old one"];
  return (
    <li className={cn("rounded-xl border p-4", decision === "confirm" ? "border-success/50 bg-success/5" : decision === "reject" ? "border-border opacity-80" : "border-border")}>
      {c.kind === "add" && (
        <>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">New {SECTION[c.section]}</p>
          <p className="mt-1 text-lg font-medium">{label(c.section, c.item)}</p>
          <Quote evidence={c.item.evidence} />
        </>
      )}
      {c.kind === "duplicate" && (
        <>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Already in your profile</p>
          <p className="mt-1 text-lg font-medium">{c.existingLabel}</p>
          {needsDecision(c) ? (
            <ul className="mt-1 text-sm text-muted-foreground">
              {Object.entries(c.fills).map(([k, v]) => <li key={k}>Add {k}: <span className="text-foreground">{Array.isArray(v) ? v.join("; ") : String(v)}</span></li>)}
            </ul>
          ) : <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><CircleCheck className="size-4" /> Nothing new, so nothing changes.</p>}
        </>
      )}
      {c.kind === "correct" && (
        <>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Change {SECTION[c.section]} · {c.field}</p>
          <p className="mt-1 text-sm">{c.targetLabel}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <p className="rounded-lg bg-secondary px-3 py-2 text-sm"><span className="block text-xs text-muted-foreground">Now</span>{c.oldValue || "(empty)"}</p>
            <p className="rounded-lg bg-ember/10 px-3 py-2 text-sm"><span className="block text-xs text-muted-foreground">Change to</span>{c.newValue}</p>
          </div>
          <div className="mt-2"><Quote evidence={c.evidence} /></div>
        </>
      )}
      {c.kind === "pref" && (
        <>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{PREF[c.field]}</p>
          <p className="mt-1 text-lg">{PREF_VALUE[c.oldValue] ?? c.oldValue} → <span className="font-medium">{PREF_VALUE[c.newValue] ?? c.newValue}</span></p>
          <Quote evidence={c.evidence} />
        </>
      )}
      {needsDecision(c) && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant={decision === "confirm" ? "ember" : "outline"} size="xl" aria-pressed={decision === "confirm"} onClick={() => onDecide("confirm")}><Check /> {yes}</Button>
          <Button variant={decision === "reject" ? "secondary" : "outline"} size="xl" aria-pressed={decision === "reject"} onClick={() => onDecide("reject")}><X /> {no}</Button>
        </div>
      )}
    </li>
  );
}

/** Shown on the profile page: pending "Tell Vox" changes, failures, and undo for the last update. */
export function ProfileUpdatePanel() {
  const { profileUpdate: u, profileUndo, run, decide, apply, undo, discard, dismissUndo } = useProfileUpdate();

  const undoBanner = profileUndo && (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-sm">
      <CircleCheck className="size-5 text-success" />
      <p className="flex-1">Your profile was updated ({profileUndo.changes} change{profileUndo.changes > 1 ? "s" : ""}). Undo puts back the profile from before that update, including any later edits.</p>
      <Button variant="outline" size="xl" onClick={() => { undo(); toast.success("Update undone. Your previous profile is back."); }}><Undo2 /> Undo update</Button>
      <Button variant="ghost" size="icon-lg" aria-label="Hide" onClick={dismissUndo}><X /></Button>
    </div>
  );
  if (!u) return undoBanner || null;

  const focus = FOCUS.find((f) => f.id === u.focus)?.label;
  if (u.status !== "review") {
    return (
      <div role="alert" className="flex flex-wrap items-start gap-3 rounded-2xl border border-destructive/30 bg-card p-5 text-sm">
        {u.status === "extracting" ? <Loader2 className="mt-0.5 size-5 animate-spin text-ember" /> : <AlertCircle className="mt-0.5 size-5 text-destructive" />}
        <div className="flex-1">
          <p className="font-medium">{u.status === "extracting" ? "Your last talk with Vox wasn't finished processing." : "We couldn't process your talk with Vox."}</p>
          <p className="mt-1 text-muted-foreground">{u.error ? `${u.error} ` : ""}<strong className="text-foreground">Your profile has not changed.</strong></p>
        </div>
        <Button variant="ember" size="xl" onClick={() => void run(u.conversationId, u.focus)}><RotateCcw /> Try again</Button>
        <Button variant="ghost" size="xl" onClick={discard}>Forget this talk</Button>
      </div>
    );
  }

  const open = u.proposals.filter(needsDecision);
  const undecided = open.filter((c) => !u.decisions[c.id]).length;
  const accepted = open.filter((c) => u.decisions[c.id] === "confirm").length;
  return (
    <>
      {undoBanner}
      <section aria-labelledby="h-update" className="rounded-2xl border border-ember/40 bg-card p-5 md:p-6">
        <h2 id="h-update" className="text-xl font-medium">Changes from your talk with Vox</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {focus && <>You wanted to add: {focus.toLowerCase()}. </>}Your current profile stays as it is. <strong className="text-foreground">Nothing changes until you say yes.</strong>
        </p>
        <ul className="mt-4 space-y-3">
          {u.proposals.map((c) => <Row key={c.id} c={c} decision={u.decisions[c.id]} onDecide={(d) => decide(c.id, d)} />)}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button variant="ember" size="xl" disabled={undecided > 0}
            onClick={() => { apply(); toast.success(accepted ? `Profile updated: ${accepted} change${accepted > 1 ? "s" : ""}` : "Nothing was changed"); }}>
            <Check /> Save my choices
          </Button>
          <Button variant="ghost" size="xl" onClick={() => { discard(); toast("Changes discarded. Your profile has not changed."); }}>Discard all</Button>
          <p className="text-sm text-muted-foreground" aria-live="polite">{undecided ? `${undecided} left to decide` : "All decided"}</p>
        </div>
      </section>
    </>
  );
}
