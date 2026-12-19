import { RESUME_LABELS, type SectionLabels } from "@/features/resume-i18n/translate";
import type { Profile, TemplateId } from "@/lib/types";
import { cn } from "@/lib/utils";

export type SectionKey = "summary" | "experience" | "education" | "projects" | "skills" | "achievements" | "certifications";

/** Printable A4 resume. Pure render: everything comes from props, so the preview is always live. */
/** `labels`/`lang`: section headings and document language for the resume language switcher (default English). */
export function ResumePreview({ profile, template, visible, labels = RESUME_LABELS.en, lang }: { profile: Profile; template: TemplateId; visible: Record<SectionKey, boolean>; labels?: SectionLabels; lang?: string }) {
  const { personal: p } = profile;
  const contact = [p.email, p.phone, p.location].filter(Boolean);
  const accent = template === "modern" ? "#c2410c" : "#111";
  const indic = lang === "te" || lang === "hi"; // letter-spacing breaks Telugu/Devanagari letter clusters

  const h = (children: string) => (
    <h3 className={cn("mb-2 mt-5 first:mt-0",
      template === "classic" && "border-b border-neutral-300 pb-1 font-heading text-[15px]",
      template === "classic" && !indic && "tracking-wide",
      template === "modern" && "text-[10px] font-semibold uppercase",
      template === "modern" && !indic && "tracking-[0.18em]",
      template === "minimal" && "text-[10px] font-medium uppercase text-neutral-400",
      template === "minimal" && !indic && "tracking-[0.22em]")}
      style={template === "modern" ? { color: accent } : undefined}>{children}</h3>
  );

  const main = (
    <>
      {visible.summary && p.summary && (<>{h(labels.profile)}<p className="text-[11.5px] leading-relaxed text-neutral-700">{p.summary}</p></>)}
      {visible.experience && profile.experience.length > 0 && (<>
        {h(labels.experience)}
        {profile.experience.map((e) => (
          <div key={e.id} className="mb-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[12.5px] font-semibold">{e.role} <span className="font-normal text-neutral-500">· {e.company}</span></p>
              <p className="shrink-0 text-[10.5px] text-neutral-500">{e.period}</p>
            </div>
            <ul className="mt-1 space-y-0.5">
              {e.bullets.map((b, i) => <li key={i} className="flex gap-2 text-[11.5px] leading-snug text-neutral-700"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-neutral-400" />{b}</li>)}
            </ul>
          </div>
        ))}
      </>)}
      {visible.projects && profile.projects.length > 0 && (<>
        {h(labels.projects)}
        {profile.projects.map((x) => (
          <div key={x.id} className="mb-2.5">
            <p className="text-[12.5px] font-semibold">{x.name} {x.tech && <span className="font-normal text-neutral-500">· {x.tech}</span>}</p>
            <p className="text-[11.5px] leading-snug text-neutral-700">{x.description}</p>
          </div>
        ))}
      </>)}
      {visible.education && profile.education.length > 0 && (<>
        {h(labels.education)}
        {profile.education.map((e) => (
          <div key={e.id} className="mb-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[12.5px] font-semibold">{e.degree} <span className="font-normal text-neutral-500">· {e.school}</span></p>
              <p className="shrink-0 text-[10.5px] text-neutral-500">{e.period}</p>
            </div>
            {e.detail && <p className="text-[11.5px] text-neutral-700">{e.detail}</p>}
          </div>
        ))}
      </>)}
    </>
  );

  const side = (
    <>
      {visible.skills && profile.skills.length > 0 && (<>
        {h(labels.skills)}
        {template === "modern" ? (
          <ul className="space-y-1.5">
            {profile.skills.map((s) => (
              <li key={s.id} className="text-[11.5px]">
                {s.name}
                {s.level > 0 && <div className="mt-0.5 h-1 rounded-full bg-neutral-200"><div className="h-1 rounded-full" style={{ width: `${s.level * 20}%`, background: accent }} /></div>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11.5px] leading-relaxed text-neutral-700">{profile.skills.map((s) => s.name).join(" · ")}</p>
        )}
      </>)}
      {visible.achievements && profile.achievements.length > 0 && (<>
        {h(labels.achievements)}
        {profile.achievements.map((a) => (
          <div key={a.id} className="mb-2">
            <p className="text-[11.5px] font-semibold leading-snug">{a.title}</p>
            {a.detail && <p className="text-[11px] leading-snug text-neutral-600">{a.detail}</p>}
          </div>
        ))}
      </>)}
      {visible.certifications && profile.certifications.length > 0 && (<>
        {h(labels.certifications)}
        {profile.certifications.map((c) => (
          <div key={c.id} className="mb-2">
            <p className="text-[11.5px] font-semibold leading-snug">{c.name}</p>
            {(c.issuer || c.year) && <p className="text-[11px] leading-snug text-neutral-600">{[c.issuer, c.year].filter(Boolean).join(" · ")}</p>}
          </div>
        ))}
      </>)}
    </>
  );

  return (
    <div id="resume-print" lang={lang} className="aspect-[210/297] w-full overflow-hidden bg-white font-sans text-neutral-900 shadow-[var(--paper-shadow)]">
      {template === "modern" ? (
        <div className="grid h-full grid-cols-[34%_1fr]">
          <div className="bg-[#faf6f1] p-[7%]">
            <div className="mb-4 grid size-12 place-items-center rounded-full text-base font-semibold text-white" style={{ background: accent }}>
              {p.name.split(" ").map((s) => s[0]).join("").slice(0, 2)}
            </div>
            {contact.length > 0 && h(labels.contact)}
            {contact.map((c) => <p key={c} className="break-words text-[11px] leading-relaxed text-neutral-700">{c}</p>)}
            <div className="mt-2">{side}</div>
          </div>
          <div className="p-[7%]">
            <h2 className="text-[26px] font-semibold leading-tight tracking-tight">{p.name}</h2>
            <p className="mb-5 text-[12.5px]" style={{ color: accent }}>{p.headline}</p>
            {main}
          </div>
        </div>
      ) : (
        <div className="h-full p-[8%]">
          <div className={cn(template === "classic" ? "text-center" : "")}>
            <h2 className={cn("leading-tight", template === "classic" ? "font-heading text-[30px]" : "text-[24px] font-light tracking-tight")}>{p.name}</h2>
            <p className="mt-1 text-[12.5px] text-neutral-600">{p.headline}</p>
            <p className="mt-1 text-[10.5px] text-neutral-500">{contact.join("  ·  ")}</p>
          </div>
          <div className={cn("mt-6 grid gap-8", template === "minimal" ? "grid-cols-[1fr_30%]" : "grid-cols-1")}>
            <div>{main}</div>
            <div>{side}</div>
          </div>
        </div>
      )}
    </div>
  );
}
