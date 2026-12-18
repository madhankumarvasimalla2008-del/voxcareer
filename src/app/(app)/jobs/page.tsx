"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, Building2, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { PageHeader } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DemoBadge, JobCard, useJobs, useSavedJobs } from "@/features/jobs/components";
import { monthlyMax, rankJobs } from "@/features/jobs/matching";
import { CATEGORIES, EMPLOYMENT_TYPES, type EmploymentType } from "@/features/jobs/types";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";

const PAY = [0, 10000, 15000, 20000, 30000];
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default function JobsPage() {
  const { profile, jobPrefs, update } = useCareer();
  const { jobs, hydrated } = useJobs();
  const { isSaved } = useSavedJobs();
  const [q, setQ] = useState("");
  const [loc, setLoc] = useState("");
  const [minPay, setMinPay] = useState(0);
  const [type, setType] = useState<EmploymentType | "">("");
  const [cat, setCat] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  if (!hydrated) return <PageSkeleton />;

  const has = (hay: string, needle: string) => hay.toLowerCase().includes(needle.trim().toLowerCase());
  const results = rankJobs(jobs, profile, jobPrefs).filter(({ job: j }) =>
    (!q.trim() || has(j.title, q) || has(j.employer, q) || has(j.category, q) || j.required_skills.some((s) => has(s, q))) &&
    (!loc.trim() || has(j.location, loc)) &&
    monthlyMax(j) >= minPay &&
    (!type || j.employment_type === type) &&
    (!cat || j.category === cat) &&
    (!savedOnly || isSaved(j.id)));
  const filtered = q || loc || minPay || type || cat || savedOnly;
  const clear = () => { setQ(""); setLoc(""); setMinPay(0); setType(""); setCat(""); setSavedOnly(false); };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Find jobs" title="Find a job"
        description={profile ? "Best matches for your confirmed skills come first." : "Talk to Vox first to get jobs matched to your skills."}
        actions={<DemoBadge className="text-xs">Demo listings, not real vacancies</DemoBadge>} />

      {/* Search */}
      <div className="grid gap-3 md:grid-cols-[1fr_16rem]">
        <label className="relative">
          <span className="sr-only">Search by job or skill</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Job or skill, e.g. electrician, driving" className="h-14 rounded-xl pl-12 text-base" />
        </label>
        <label className="relative">
          <span className="sr-only">Location</span>
          <MapPin className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input value={loc} onChange={(e) => setLoc(e.target.value)} placeholder="City or Remote" className="h-14 rounded-xl pl-12 text-base" />
        </label>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <Chips label="Type of work" value={type} onChange={(v) => setType(v as EmploymentType | "")}
          options={[{ id: "", label: "All" }, ...EMPLOYMENT_TYPES]} />
        <Chips label="Minimum pay per month" value={String(minPay)} onChange={(v) => setMinPay(Number(v))}
          options={PAY.map((p) => ({ id: String(p), label: p ? `${inr(p)}+` : "Any pay" }))} />
        <Chips label="Category" value={cat} onChange={setCat} options={[{ id: "", label: "All" }, ...CATEGORIES.map((c) => ({ id: c, label: c }))]} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={savedOnly ? "secondary" : "outline"} size="xl" aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}>
            <Bookmark /> Saved jobs only
          </Button>
          {filtered ? <Button variant="ghost" size="xl" onClick={clear}><X /> Clear filters</Button> : null}
        </div>
      </div>

      {/* Preferences used for matching */}
      <details className="rounded-2xl border border-border bg-card p-4">
        <summary className="flex min-h-10 cursor-pointer items-center gap-2 font-medium"><SlidersHorizontal className="size-4" /> My job preferences (used for matching)</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">Where do you want to work?
            <Input value={jobPrefs.location} placeholder="e.g. Hyderabad" className="h-12 text-base"
              onChange={(e) => update((s) => ({ jobPrefs: { ...s.jobPrefs, location: e.target.value } }))} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">What type of work?
            <select value={jobPrefs.employment_type} className="h-12 rounded-lg border border-input bg-background px-3 text-base"
              onChange={(e) => update((s) => ({ jobPrefs: { ...s.jobPrefs, employment_type: e.target.value as EmploymentType | "" } }))}>
              <option value="">Any</option>
              {EMPLOYMENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
        </div>
      </details>

      <p className="text-sm text-muted-foreground" aria-live="polite">{results.length} job{results.length === 1 ? "" : "s"} found</p>
      {results.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {results.map(({ job, match }) => <JobCard key={job.id} job={job} match={profile ? match : undefined} />)}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border px-6 py-14 text-center">
          <p className="text-lg font-medium">No jobs match these filters</p>
          <Button variant="outline" size="xl" className="mt-4" onClick={clear}><X /> Clear filters</Button>
        </div>
      )}

      <p className="flex items-center gap-2 border-t border-border pt-6 text-sm text-muted-foreground">
        <Building2 className="size-4" /> Hiring?{" "}
        <Link href="/employer" className="font-medium text-foreground underline-offset-4 hover:underline">Open the employer demo portal</Link>
      </p>
    </div>
  );
}

function Chips({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[];
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-muted-foreground">{label}</legend>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
            className={cn("h-11 shrink-0 rounded-full border px-4 text-sm transition-colors",
              value === o.id ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground/30")}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
