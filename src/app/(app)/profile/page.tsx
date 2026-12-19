"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Award, Mic, BadgeCheck, Briefcase, Check, CheckCheck, Compass, FlaskConical, FolderGit2, GraduationCap, Pencil, Plus, ScrollText, Sparkles, Trash2, UserRound, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/brand";
import { NoProfile, PageSkeleton } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProfileUpdatePanel } from "@/features/profile-update/review-panel";
import { completion, useCareer } from "@/lib/store";
import {
  profileCompleteness,
  SKILL_EVIDENCE_LABELS,
  skillEvidenceFor,
  VERIFICATION_STATUS_LABELS,
  verificationStatusFor,
} from "@/lib/trust";
import { LIST_SECTIONS, type Evidence, type ListSection, type Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

type Field = { key: string; label: string; multiline?: boolean; lines?: boolean };

const SECTIONS: { key: Exclude<ListSection, "skills">; title: string; icon: typeof Briefcase; fields: Field[]; title_: (i: Record<string, unknown>) => string; sub: (i: Record<string, unknown>) => string }[] = [
  { key: "experience", title: "Work experience", icon: Briefcase,
    fields: [{ key: "role", label: "Role" }, { key: "company", label: "Company" }, { key: "period", label: "Period" }, { key: "bullets", label: "Highlights (one per line)", multiline: true, lines: true }],
    title_: (i) => `${i.role} · ${i.company}`, sub: (i) => String(i.period) },
  { key: "education", title: "Education", icon: GraduationCap,
    fields: [{ key: "degree", label: "Degree" }, { key: "school", label: "School" }, { key: "period", label: "Period" }, { key: "detail", label: "Details" }],
    title_: (i) => String(i.degree), sub: (i) => `${i.school} · ${i.period}` },
  { key: "projects", title: "Projects", icon: FolderGit2,
    fields: [{ key: "name", label: "Name" }, { key: "tech", label: "Tools & tech" }, { key: "description", label: "Description", multiline: true }],
    title_: (i) => String(i.name), sub: (i) => String(i.tech) },
  { key: "achievements", title: "Achievements", icon: Award,
    fields: [{ key: "title", label: "Title" }, { key: "detail", label: "Details" }],
    title_: (i) => String(i.title), sub: (i) => String(i.detail) },
  { key: "certifications", title: "Certifications", icon: ScrollText,
    fields: [{ key: "name", label: "Certification" }, { key: "issuer", label: "Issuer" }, { key: "year", label: "Year" }],
    title_: (i) => String(i.name), sub: (i) => [i.issuer, i.year].filter(Boolean).join(" · ") },
  { key: "interests", title: "Career interests", icon: Compass,
    fields: [{ key: "title", label: "Interest" }],
    title_: (i) => String(i.title), sub: () => "" },
];

const BLANK: Record<string, Record<string, unknown>> = {
  experience: { role: "New role", company: "Company", period: "", bullets: [] },
  education: { degree: "Degree", school: "School", period: "", detail: "" },
  projects: { name: "New project", tech: "", description: "" },
  achievements: { title: "New achievement", detail: "" },
  certifications: { name: "New certification", issuer: "", year: "" },
  interests: { title: "New interest" },
};

const STATUS_LABEL: Record<Evidence["evidence_status"], string> = { explicitly_stated: "Stated", inferred: "Inferred", unconfirmed: "Unclear" };

/** The transcript words an AI-extracted fact rests on, plus how sure the extractor was. */
function EvidenceNote({ evidence, label }: { evidence?: Evidence; label?: string }) {
  if (!evidence) return null;
  return (
    <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {label && <span className="font-medium text-foreground/80">{label}</span>}
      <span className={cn("rounded-full px-1.5 py-px text-[10px] font-medium uppercase tracking-wide",
        evidence.evidence_status === "explicitly_stated" ? "bg-success/15 text-success" : "bg-ember/12 text-ember-ink")}>
        {STATUS_LABEL[evidence.evidence_status]} · {Math.round(evidence.confidence * 100)}%
      </span>
      {evidence.source_quote ? <q className="italic">{evidence.source_quote}</q> : <span className="italic">No supporting quote found, please check this.</span>}
    </p>
  );
}

function UnconfirmedTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ember/12 px-2 py-0.5 text-[11px] font-medium text-ember-ink">
      <Sparkles className="size-3" /> Unconfirmed
    </span>
  );
}

export default function ProfilePage() {
  const { profile, hydrated, update } = useCareer();
  if (!hydrated) return <PageSkeleton />;
  if (!profile) return <NoProfile what="profile" />;

  const set = (fn: (p: Profile) => void) =>
    update((s) => { const p = structuredClone(s.profile!); fn(p); return { profile: p }; });

  const pct = completion(profile);
  const completeness = profileCompleteness(profile);
  const verificationStatus = verificationStatusFor(profile);
  const confirmAll = () => {
    set((p) => {
      p.personal.confirmed = true;
      LIST_SECTIONS.forEach((k) => (p[k] as { confirmed: boolean }[]).forEach((i) => (i.confirmed = true)));
    });
    toast.success("All information confirmed by you (not externally verified).");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Worker & career profile"
        title="Review your details"
        description={<>Items marked <span className="text-ember">Unconfirmed</span> need your review. Confirming adds them to your resume — it does not verify credentials.</>}
        actions={<>
          <Link href="/interview" className={buttonVariants({ variant: "outline", size: "xl" })}><Mic /> Tell Vox something new</Link>
          <Button variant="outline" size="xl" onClick={confirmAll} disabled={pct === 100}><CheckCheck /> Confirm all</Button>
          <Link href="/resume" className={buttonVariants({ variant: "ember", size: "xl" })}>Build resume <ArrowRight /></Link>
        </>}
      />

      <ProfileUpdatePanel />

      {profile.source === "demo" && (
        <p role="note" className="flex items-start gap-2 rounded-2xl border border-dashed border-ember/40 bg-ember/[0.04] px-5 py-4 text-sm">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-ember" />
          <span><span className="font-medium">DEMO — Fictional sample profile.</span> <span className="text-muted-foreground">This does not represent a real worker or verified employment record. Changes stay in this browser demo only.</span></span>
        </p>
      )}

      {/* Three distinct trust indicators: completeness ≠ skill evidence ≠ verification status */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Profile completeness</p>
          <p className="text-xl font-semibold tabular-nums">{completeness}% complete</p>
          <div className="relative h-1.5 overflow-hidden rounded-full bg-secondary">
            <motion.div className="absolute inset-y-0 left-0 rounded-full bg-ember" animate={{ width: `${completeness}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
          </div>
          <p className="text-xs text-muted-foreground">{pct}% reviewed & confirmed by you</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Skill evidence</p>
          <p className="inline-flex items-center gap-1.5 text-base font-semibold">
            <Sparkles className="size-4 text-ember" aria-hidden />
            {SKILL_EVIDENCE_LABELS.self_reported}
          </p>
          <p className="text-xs text-muted-foreground">Levels: Self-reported · Portfolio-supported · Employer-endorsed · Formally certified · Independently assessed</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Verification status</p>
          <p className="inline-flex items-center gap-1.5 text-base font-semibold">
            <BadgeCheck className={cn("size-4", verificationStatus === "verified" ? "text-success" : "text-muted-foreground")} aria-hidden />
            {VERIFICATION_STATUS_LABELS[verificationStatus]}
          </p>
          <p className="text-xs text-muted-foreground">Completing your profile never marks skills as verified.</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <PersonalCard profile={profile} set={set} />
          {SECTIONS.map((sec) => (
            <section key={sec.key} aria-labelledby={`h-${sec.key}`}>
              <div className="mb-3 flex items-center justify-between">
                <h2 id={`h-${sec.key}`} className="flex items-center gap-2 text-lg font-medium"><sec.icon className="size-4 text-muted-foreground" />{sec.title}</h2>
                <Button variant="ghost" size="sm" onClick={() => set((p) => {
                  (p[sec.key] as unknown as Record<string, unknown>[]).push({ ...BLANK[sec.key], id: crypto.randomUUID(), confirmed: true });
                })}><Plus /> Add</Button>
              </div>
              <div className="space-y-3">
                <AnimatePresence initial={false}>
                  {(profile[sec.key] as unknown as (Record<string, unknown> & { id: string; confirmed: boolean; evidence?: Evidence })[]).map((item, idx) => (
                    <ItemCard key={item.id} item={item} fields={sec.fields} title={sec.title_(item)} sub={sec.sub(item)}
                      onSave={(next) => set((p) => { (p[sec.key] as unknown as Record<string, unknown>[])[idx] = { ...next, confirmed: true }; })}
                      onConfirm={() => set((p) => { p[sec.key][idx].confirmed = true; })}
                      onDelete={() => set((p) => { p[sec.key].splice(idx, 1); })} />
                  ))}
                </AnimatePresence>
                {profile[sec.key].length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Nothing here yet.</p>}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
          <SkillsCard profile={profile} set={set} />
          <Card className="text-sm">
            <h3 className="font-medium">Confirmation vs. verification</h3>
            <ul className="mt-3 space-y-2 text-muted-foreground">
              <li className="flex gap-2"><span className="mt-1.5 size-2 shrink-0 rounded-full border border-dashed border-ember" /> Dashed border — needs your review.</li>
              <li className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" /> Confirmed — approved by you for your resume.</li>
              <li className="flex gap-2"><Sparkles className="mt-0.5 size-4 shrink-0 text-ember" /> Self-reported — not yet verified by an employer or institute.</li>
              <li className="flex gap-2"><Pencil className="mt-0.5 size-4 shrink-0" /> Saving an edit confirms the item for your resume.</li>
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function ItemCard({ item, fields, title, sub, onSave, onConfirm, onDelete }: {
  item: Record<string, unknown> & { id: string; confirmed: boolean; evidence?: Evidence }; fields: Field[]; title: string; sub: string;
  onSave: (next: Record<string, unknown>) => void; onConfirm: () => void; onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const startEdit = () => {
    setDraft(Object.fromEntries(fields.map((f) => [f.key, f.lines ? (item[f.key] as string[]).join("\n") : String(item[f.key] ?? "")])));
    setEditing(true);
  };
  const save = () => {
    const next = { ...item };
    for (const f of fields) next[f.key] = f.lines ? draft[f.key].split("\n").map((s) => s.trim()).filter(Boolean) : draft[f.key].trim();
    onSave(next);
    setEditing(false);
    toast.success("Saved and confirmed");
  };
  const bullets = fields.find((f) => f.lines) ? (item.bullets as string[]) : null;
  const desc = typeof item.description === "string" ? item.description : null;

  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
      className={cn("group rounded-2xl border bg-card p-5 transition-colors",
        item.confirmed ? "border-border" : "border-dashed border-ember/50 bg-ember/[0.03]")}>
      {editing ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((f) => (
              <label key={f.key} className={cn("space-y-1.5 text-xs text-muted-foreground", f.multiline && "sm:col-span-2")}>
                {f.label}
                {f.multiline
                  ? <Textarea rows={4} value={draft[f.key]} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} className="text-sm text-foreground" />
                  : <Input value={draft[f.key]} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} className="h-9 text-sm text-foreground" />}
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}><X /> Cancel</Button>
            <Button type="submit" variant="ember"><Check /> Save & confirm</Button>
          </div>
        </form>
      ) : (
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-medium">{title}</h3>
              {item.confirmed ? <BadgeCheck className="size-4 text-success" aria-label="Confirmed" /> : <UnconfirmedTag />}
            </div>
            {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
            {desc && <p className="mt-2 text-sm text-muted-foreground">{desc}</p>}
            {bullets && bullets.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                {bullets.map((b, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" />{b}</li>)}
              </ul>
            )}
            {!item.confirmed && <EvidenceNote evidence={item.evidence} />}
          </div>
          <div className="flex shrink-0 gap-1 opacity-100 transition-opacity md:opacity-60 md:group-hover:opacity-100 md:focus-within:opacity-100">
            {!item.confirmed && <Button size="sm" variant="ember" onClick={onConfirm}><Check /> Confirm</Button>}
            <Button size="icon-sm" variant="ghost" onClick={startEdit} aria-label="Edit"><Pencil /></Button>
            <Button size="icon-sm" variant="ghost" onClick={onDelete} aria-label="Delete" className="hover:text-destructive"><Trash2 /></Button>
          </div>
        </div>
      )}
    </motion.article>
  );
}

function PersonalCard({ profile, set }: { profile: Profile; set: (fn: (p: Profile) => void) => void }) {
  const p = profile.personal;
  const fields = [
    ["name", "Full name", "Optional until applying", "name"],
    ["headline", "Work title / trade", "e.g. Bike Mechanic", "organization-title"],
    ["email", "Email", "Optional", "email"],
    ["phone", "Phone", "Optional", "tel"],
    ["location", "Location (manual)", "e.g. Kukatpally, Hyderabad", "address-level2"],
  ] as const;
  return (
    <section className={cn("rounded-2xl border bg-card p-5", p.confirmed ? "border-border" : "border-dashed border-ember/50 bg-ember/[0.03]")} aria-labelledby="h-personal">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="h-personal" className="flex items-center gap-2 text-lg font-medium"><UserRound className="size-4 text-muted-foreground" /> Personal information</h2>
        {p.confirmed
          ? <span className="inline-flex items-center gap-1 text-xs text-success"><BadgeCheck className="size-4" /> Confirmed by you</span>
          : <div className="flex items-center gap-2"><UnconfirmedTag /><Button size="sm" variant="ember" onClick={() => set((x) => { x.personal.confirmed = true; })}><Check /> Confirm</Button></div>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([k, label, placeholder, autoComplete]) => (
          <label key={k} className="space-y-1.5 text-xs text-muted-foreground">
            {label}
            <Input
              value={p[k]}
              placeholder={placeholder}
              autoComplete={autoComplete}
              onChange={(e) => set((x) => { x.personal[k] = e.target.value; })}
              className="h-11 text-sm text-foreground"
            />
          </label>
        ))}
        <label className="space-y-1.5 text-xs text-muted-foreground sm:col-span-2">
          Summary
          <Textarea rows={3} value={p.summary} onChange={(e) => set((x) => { x.personal.summary = e.target.value; })} className="text-sm text-foreground" />
        </label>
      </div>
      {!p.confirmed && p.evidence && (["name", "headline", "summary"] as const).map((k) => (
        <EvidenceNote key={k} label={k === "name" ? "Name" : k === "headline" ? "Headline" : "Summary"} evidence={p.evidence?.[k]} />
      ))}
    </section>
  );
}

function SkillsCard({ profile, set }: { profile: Profile; set: (fn: (p: Profile) => void) => void }) {
  const [name, setName] = useState("");
  return (
    <Card aria-labelledby="h-skills">
      <h2 id="h-skills" className="flex items-center gap-2 text-lg font-medium"><Wrench className="size-4 text-muted-foreground" /> Skills</h2>
      <p className="mt-1 text-xs text-muted-foreground">Click a dashed skill to confirm it. Click the dots to set your level.</p>
      <ul className="mt-4 space-y-2">
        {profile.skills.map((s, idx) => (
          <li key={s.id} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm",
            s.confirmed ? "border-border" : "border-dashed border-ember/50 bg-ember/[0.04]")}>
            <button className="flex-1 text-left" onClick={() => set((p) => { p.skills[idx].confirmed = !p.skills[idx].confirmed; })}
              aria-label={`${s.name}, ${s.confirmed ? "confirmed" : "unconfirmed"} — toggle`}>
              {s.name} {s.kind === "soft" && <span className="ml-1 text-[10px] uppercase tracking-wide text-muted-foreground">soft</span>}
              <span className="ml-1.5 rounded-full bg-secondary px-1.5 py-px text-[10px] font-medium text-muted-foreground">
                {SKILL_EVIDENCE_LABELS[skillEvidenceFor(s.name, profile)]}
              </span>
              {!s.confirmed && <Sparkles className="ml-1 inline size-3 text-ember" />}
              {!s.confirmed && s.evidence && (
                <span className="mt-0.5 block text-[11px] text-muted-foreground">
                  {STATUS_LABEL[s.evidence.evidence_status]} · {s.evidence.source_quote ? <q className="italic">{s.evidence.source_quote}</q> : "no quote found"}
                </span>
              )}
            </button>
            <span className="flex gap-0.5">
              {[1, 2, 3, 4, 5].map((l) => (
                <button key={l} aria-label={`Level ${l}`} onClick={() => set((p) => { p.skills[idx].level = l; })}
                  className={cn("size-2.5 rounded-full transition-colors", l <= s.level ? "bg-ember" : "bg-secondary hover:bg-muted-foreground")} />
              ))}
            </span>
            <button aria-label={`Remove ${s.name}`} onClick={() => set((p) => { p.skills.splice(idx, 1); })} className="text-muted-foreground hover:text-destructive">
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        set((p) => { p.skills.push({ id: crypto.randomUUID(), name: name.trim(), level: 3, confirmed: true }); });
        setName("");
      }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a skill" className="h-9" aria-label="New skill" />
        <Button type="submit" variant="outline" size="icon-lg" aria-label="Add skill"><Plus /></Button>
      </form>
    </Card>
  );
}
