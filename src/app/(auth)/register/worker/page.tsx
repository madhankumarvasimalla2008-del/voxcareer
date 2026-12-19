"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ENTRY_LANGS, resolveEntryLang, type EntryLang } from "@/features/worker-entry/translations";
import { useCareer } from "@/lib/store";
import { AuthShell, Field, Notice, passwordProblem, postAuth, TextLink } from "../../auth-ui";

const TRADES = [
  { id: "mechanic", label: "Motorcycle / Auto Mechanic" },
  { id: "electrician", label: "Electrician" },
  { id: "plumber", label: "Plumber" },
  { id: "carpenter", label: "Carpenter" },
  { id: "welder", label: "Welder" },
  { id: "painter", label: "Painter" },
  { id: "driver", label: "Driver" },
  { id: "tailor", label: "Tailor" },
];

export default function WorkerRegisterPage() {
  return (
    <Suspense>
      <WorkerRegisterForm />
    </Suspense>
  );
}

function WorkerRegisterForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { signedIn } = useCareer();
  const [lang, setLang] = useState<EntryLang>(resolveEntryLang(params.get("lang") ?? undefined));
  const [occupation, setOccupation] = useState("electrician");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    const form = new FormData(el);
    const name = String(form.get("name")).trim();
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    const problem = !name ? "Tell us your name." : passwordProblem(password) ?? (password !== form.get("confirm") ? "The passwords don't match." : null);
    if (problem) return setError(problem);

    setBusy(true);
    setError(null);
    const res = await postAuth("/api/auth/register", {
      role: "worker",
      name,
      email,
      password,
      language: lang,
      occupation,
    });
    if (res.error) {
      setBusy(false);
      return setError(res.error);
    }
    el.reset();
    setBusy(false);
    signedIn(res.user!);
    router.replace(`/worker/onboarding?lang=${lang}&trade=${encodeURIComponent(occupation)}`);
  };

  return (
    <AuthShell
      title="Worker registration"
      subtitle="Create your skill profile, find daily work, and apply for monthly jobs."
      footer={<>Registering a company instead? <TextLink href="/register/company">Company sign-up</TextLink> · <TextLink href="/login">Log in</TextLink></>}
    >
      <form onSubmit={submit} className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Your name" name="name" autoComplete="name" required autoFocus maxLength={80} />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          hint="Uses the existing email/password demo authentication (mobile OTP sign-in is not enabled yet)."
        />
        <div className="space-y-1.5">
          <label htmlFor="w-lang" className="text-sm font-medium">Preferred language</label>
          <select
            id="w-lang"
            value={lang}
            onChange={(e) => setLang(e.target.value as EntryLang)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {ENTRY_LANGS.map((l) => (
              <option key={l.code} value={l.code}>{l.native} ({l.label})</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="w-trade" className="text-sm font-medium">Trade or occupation</label>
          <select
            id="w-trade"
            value={occupation}
            onChange={(e) => setOccupation(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {TRADES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </div>
        <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters, with letters and numbers." />
        <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" required />
        <Button type="submit" variant="ember" size="lg" className="h-11 w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {busy ? "Creating worker account…" : "Create Worker account"}
        </Button>
      </form>
    </AuthShell>
  );
}
