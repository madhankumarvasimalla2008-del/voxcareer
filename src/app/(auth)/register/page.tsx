"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCareer } from "@/lib/store";
import { AuthShell, Field, Notice, passwordProblem, postAuth, TextLink } from "../auth-ui";

export default function RegisterPage() {
  const router = useRouter();
  const { signedIn } = useCareer();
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
    const res = await postAuth("/api/auth/register", { name, email, password });
    if (res.error) {
      setBusy(false);
      return setError(res.error);
    }
    el.reset(); // this page stays alive (hidden) after leaving it: don't keep the password in it
    setBusy(false);
    signedIn(res.user!);
    router.replace("/onboarding");
  };

  return (
    <AuthShell title="Create a demo account" subtitle="Keeps your profile, resume and interviews between visits and on other devices."
      footer={<>Already have one? <TextLink href="/login">Log in</TextLink></>}>
      <form onSubmit={submit} className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Your name" name="name" autoComplete="name" required autoFocus maxLength={80} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters, with letters and numbers." />
        <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" required />
        <Button type="submit" variant="ember" size="lg" className="h-10 w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {busy ? "Creating account…" : "Create demo account"}
        </Button>
      </form>
    </AuthShell>
  );
}
