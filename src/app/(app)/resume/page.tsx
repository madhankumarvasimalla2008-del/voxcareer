"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, Eye, EyeOff, Languages, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/brand";
import { ResumePreview, type SectionKey } from "@/components/resume-preview";
import { NoProfile, PageSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RESUME_LABELS, RESUME_LANGS } from "@/features/resume-i18n/translate";
import { useResumeTranslation } from "@/features/resume-i18n/use-resume-translation";
import { useCareer } from "@/lib/store";
import { LIST_SECTIONS, type Profile, type TemplateId } from "@/lib/types";
import { cn } from "@/lib/utils";

const TEMPLATES: { id: TemplateId; name: string; desc: string }[] = [
  { id: "modern", name: "Modern", desc: "Sidebar, skill bars, warm accent" },
  { id: "classic", name: "Classic", desc: "Serif, centred, timeless" },
  { id: "minimal", name: "Minimal", desc: "Airy, quiet, two-column" },
];

const SECTION_LABELS: Record<SectionKey, string> = {
  summary: "Summary", experience: "Experience", projects: "Projects", education: "Education", skills: "Skills", achievements: "Achievements", certifications: "Certifications",
};

export default function ResumePage() {
  const { profile, template, hydrated, update } = useCareer();
  const [visible, setVisible] = useState<Record<SectionKey, boolean>>({ summary: true, experience: true, projects: true, education: true, skills: true, achievements: true, certifications: true });
  const [includeUnconfirmed, setIncludeUnconfirmed] = useState(false);

  if (!hydrated) return <PageSkeleton />;
  if (!profile) return <NoProfile what="resume" />;
  return <ResumeBuilder profile={profile} template={template} update={update} visible={visible} setVisible={setVisible} includeUnconfirmed={includeUnconfirmed} setIncludeUnconfirmed={setIncludeUnconfirmed} />;
}

type BuilderProps = {
  profile: Profile; template: TemplateId; update: ReturnType<typeof useCareer>["update"];
  visible: Record<SectionKey, boolean>; setVisible: (v: Record<SectionKey, boolean>) => void;
  includeUnconfirmed: boolean; setIncludeUnconfirmed: (v: boolean) => void;
};

function ResumeBuilder({ profile, template, update, visible, setVisible, includeUnconfirmed, setIncludeUnconfirmed }: BuilderProps) {
  const tr = useResumeTranslation(profile); // the selected language; `profile` itself is never translated in place
  const view = tr.view;

  const set = (fn: (p: Profile) => void) => update((s) => { const p = structuredClone(s.profile!); fn(p); return { profile: p }; });

  // Only confirmed facts go on the resume unless the user opts in. Unconfirmed personal info
  // (AI-extracted name, headline, summary) is blanked too; contact details are user-entered.
  const shown: Profile = includeUnconfirmed ? view : {
    ...view,
    ...Object.fromEntries(LIST_SECTIONS.map((k) => [k, (view[k] as { confirmed: boolean }[]).filter((i) => i.confirmed)])),
    personal: view.personal.confirmed ? view.personal : { ...view.personal, name: "", headline: "", summary: "" },
  };
  const hidden = LIST_SECTIONS.reduce((n, k) => n + (profile[k] as { confirmed: boolean }[]).filter((i) => !i.confirmed).length, profile.personal.confirmed ? 0 : 1);

  const download = () => {
    // The PDF is printed from the live preview, so it's always the selected language; never a half-translated one.
    if (!tr.ready) {
      toast.error(tr.error ? "The translation isn't available, so there's nothing to download in this language yet." : "The translation is still being prepared. Try again in a moment.",
        { description: "Choose “Original language” to download the original resume now." });
      return;
    }
    const prev = document.title;
    document.title = `${profile.personal.name.replace(/\s+/g, "_")}_Resume${tr.target ? `_${tr.target.toUpperCase()}` : ""}`;
    toast("Choose “Save as PDF” as the destination", { description: "Your browser's print dialog creates a crisp vector PDF." });
    setTimeout(() => { window.print(); document.title = prev; }, 300);
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Resume builder" title="Your resume, live"
        description="Every change updates the preview instantly. Only confirmed information is included by default."
        actions={<Button variant="ember" size="xl" onClick={download}><Download /> Download PDF</Button>} />

      <div className="grid gap-8 lg:grid-cols-[380px_1fr]">
        <div className="space-y-6">
          <Card>
            <h2 className="text-sm font-medium">Template</h2>
            <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Template">
              {TEMPLATES.map((t) => (
                <button key={t.id} role="radio" aria-checked={template === t.id} onClick={() => update({ template: t.id })}
                  className={cn("rounded-xl border p-2 text-left transition-all hover:border-foreground/30",
                    template === t.id ? "border-ember bg-ember/[0.06]" : "border-border")}>
                  <TemplateThumb id={t.id} />
                  <span className="mt-2 block text-sm font-medium">{t.name}</span>
                  <span className="block text-[11px] leading-tight text-muted-foreground">{t.desc}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-sm font-medium">Sections</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(SECTION_LABELS) as SectionKey[]).map((k) => (
                <button key={k} onClick={() => setVisible({ ...visible, [k]: !visible[k] })} aria-pressed={visible[k]}
                  className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                    visible[k] ? "border-foreground/20 bg-secondary text-foreground" : "border-border text-muted-foreground line-through")}>
                  {visible[k] ? <Eye className="size-3" /> : <EyeOff className="size-3" />} {SECTION_LABELS[k]}
                </button>
              ))}
            </div>
            {hidden > 0 && (
              <label className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-ember/40 bg-ember/[0.04] p-3 text-xs">
                <input type="checkbox" checked={includeUnconfirmed} onChange={(e) => setIncludeUnconfirmed(e.target.checked)} className="mt-0.5 accent-[var(--ember)]" />
                <span>
                  <span className="flex items-center gap-1 font-medium"><AlertTriangle className="size-3.5 text-ember" /> {hidden} unconfirmed item{hidden > 1 ? "s" : ""} hidden</span>
                  <span className="text-muted-foreground">Include them anyway, or <Link href="/profile" className="text-ember underline-offset-2 hover:underline">review them</Link>.</span>
                </span>
              </label>
            )}
          </Card>

          <Card className="space-y-4">
            <h2 className="text-sm font-medium">Edit content</h2>
            <label className="block space-y-1.5 text-xs text-muted-foreground">Name
              <Input value={profile.personal.name} onChange={(e) => set((p) => { p.personal.name = e.target.value; p.personal.confirmed = true; })} className="h-9 text-sm text-foreground" />
            </label>
            <label className="block space-y-1.5 text-xs text-muted-foreground">Headline
              <Input value={profile.personal.headline} onChange={(e) => set((p) => { p.personal.headline = e.target.value; p.personal.confirmed = true; })} className="h-9 text-sm text-foreground" />
            </label>
            <label className="block space-y-1.5 text-xs text-muted-foreground">Summary
              <Textarea rows={4} value={profile.personal.summary} onChange={(e) => set((p) => { p.personal.summary = e.target.value; p.personal.confirmed = true; })} className="text-sm text-foreground" />
            </label>
            {profile.experience.map((x, i) => (
              <label key={x.id} className="block space-y-1.5 text-xs text-muted-foreground">{x.role} · highlights
                <Textarea rows={3} value={x.bullets.join("\n")}
                  onChange={(e) => set((p) => { p.experience[i].bullets = e.target.value.split("\n"); p.experience[i].confirmed = true; })} className="text-sm text-foreground" />
              </label>
            ))}
          </Card>
        </div>

        <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <div className="mx-auto max-w-[680px] space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-sm font-medium"><Languages className="size-4" aria-hidden /> Resume language</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Resume language">
                {RESUME_LANGS.map((l) => (
                  <button key={l.id} role="radio" aria-checked={tr.lang === l.id} onClick={() => tr.select(l.id)}
                    className={cn("min-h-9 rounded-full border px-3 text-sm transition-colors",
                      tr.lang === l.id ? "border-ember bg-ember/[0.08] font-medium text-foreground" : "border-border text-muted-foreground hover:border-foreground/30")}>
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div aria-live="polite" className="text-xs text-muted-foreground">
              {tr.error ? (
                <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/[0.06] p-2.5 text-foreground">
                  <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
                  <span className="flex-1">{tr.error} Showing the original resume.</span>
                  <Button variant="outline" size="sm" onClick={tr.retry}><RotateCcw /> Retry translation</Button>
                </div>
              ) : tr.busy ? (
                <span className="flex items-center gap-1.5"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Translating… Parts not translated yet are shown in the original language.</span>
              ) : tr.target ? (
                <span>
                  Translated by AI from your resume. Edits are made in the original language and the translation follows.
                  {tr.kept > 0 && ` ${tr.kept} item${tr.kept > 1 ? "s were" : " was"} kept in the original language because the translation couldn't be checked.`}
                </span>
              ) : null}
            </div>
          </div>
          <div className="mx-auto max-w-[680px] rounded-2xl border border-border bg-canvas p-4 md:p-8">
            <ResumePreview profile={shown} template={template} visible={visible} labels={tr.target ? RESUME_LABELS[tr.target] : undefined} lang={tr.target ?? undefined} />
          </div>
        </div>
      </div>
    </div>
  );
}

function TemplateThumb({ id }: { id: TemplateId }) {
  return (
    <div className="aspect-[3/4] overflow-hidden rounded-md bg-white p-1.5 ring-1 ring-black/5">
      {id === "modern" ? (
        <div className="grid h-full grid-cols-[35%_1fr] gap-1">
          <div className="rounded-sm bg-orange-100" />
          <div className="space-y-1"><div className="h-1.5 w-3/4 rounded bg-neutral-800" /><div className="h-1 w-1/2 rounded bg-orange-600" />{[0, 1, 2, 3].map((i) => <div key={i} className="h-0.5 rounded bg-neutral-300" />)}</div>
        </div>
      ) : (
        <div className={cn("space-y-1", id === "classic" && "flex flex-col items-center")}>
          <div className="h-1.5 w-2/3 rounded bg-neutral-800" /><div className="h-1 w-1/2 rounded bg-neutral-400" />
          <div className="h-px w-full bg-neutral-300" />
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-0.5 w-full rounded bg-neutral-300" />)}
        </div>
      )}
    </div>
  );
}
