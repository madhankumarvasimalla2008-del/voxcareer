"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCareer } from "@/lib/store";
import { AuthShell, Field, Notice, passwordProblem, postAuth, TextLink } from "../../auth-ui";

export default function CompanyRegisterPage() {
  const router = useRouter();
  const { signedIn } = useCareer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    const form = new FormData(el);
    const contactName = String(form.get("name")).trim();
    const companyName = String(form.get("companyName")).trim();
    const tradeFocus = String(form.get("tradeFocus")).trim();
    const location = String(form.get("location")).trim();
    const contactNote = String(form.get("contactNote")).trim();
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));

    const problem =
      !contactName ? "Enter the contact person's name."
        : !companyName ? "Enter your company or business name."
          : !location ? "Enter your business location."
            : passwordProblem(password) ?? (password !== form.get("confirm") ? "The passwords don't match." : null);
    if (problem) return setError(problem);

    setBusy(true);
    setError(null);
    const res = await postAuth("/api/auth/register", {
      role: "employer",
      name: contactName,
      email,
      password,
      company: {
        name: companyName,
        tradeFocus,
        location,
        description: "",
        contactNote,
      },
    });
    if (res.error) {
      setBusy(false);
      return setError(res.error);
    }
    el.reset();
    setBusy(false);
    signedIn(res.user!);
    router.replace("/company/dashboard");
  };

  return (
    <AuthShell
      title="Company registration"
      subtitle="Post daily service requests, publish monthly vacancies, and review applicants."
      footer={<>Looking for work instead? <TextLink href="/register/worker">Worker sign-up</TextLink> · <TextLink href="/login">Log in</TextLink></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <p role="note" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
          <span>New company profiles are created with status <strong>Not verified</strong>. VOXCAREER does not claim employer verification until a real review is completed.</span>
        </p>
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Contact person's name" name="name" autoComplete="name" required autoFocus maxLength={80} />
        <Field label="Company / business name" name="companyName" required maxLength={120} placeholder="e.g. Sri Sai Electrical Works" />
        <Field label="Business category" name="tradeFocus" maxLength={120} placeholder="e.g. Electrical, Automotive, Construction" />
        <Field label="Business location" name="location" required maxLength={120} placeholder="e.g. Hyderabad, Telangana" />
        <Field label="Contact details (optional note)" name="contactNote" maxLength={200} placeholder="Office hours or contact note (never auto-shared)" />
        <Field label="Login email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters, with letters and numbers." />
        <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" required />
        <Button type="submit" variant="ember" size="lg" className="h-11 w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {busy ? "Creating company account…" : "Create Company account"}
        </Button>
      </form>
    </AuthShell>
  );
}
