"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { safeNext } from "@/lib/cloud";
import { useCareer } from "@/lib/store";
import { AuthShell, Field, Notice, postAuth, TextLink } from "../auth-ui";

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Log in to your VOXCAREER demo account."
      footer={<>New here? <TextLink href="/register">Create a demo account</TextLink></>}>
      <Suspense><LoginForm /></Suspense>
    </AuthShell>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { account, authReady, signedIn } = useCareer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = safeNext(params.get("next"));
  const notice = params.get("deleted") ? "Your demo account and all its data were deleted." : null;

  // Already signed in (the proxy can't tell from the cookie alone whether it's still valid).
  useEffect(() => { if (authReady && account) router.replace(next); }, [authReady, account, next, router]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    const form = new FormData(el);
    setBusy(true);
    setError(null);
    const res = await postAuth("/api/auth/login", { email: String(form.get("email")).trim(), password: String(form.get("password")) });
    if (res.error) {
      setError(res.error);
      setBusy(false);
      return;
    }
    // Next keeps this page alive (hidden) after leaving it: don't leave the password or a busy button behind.
    el.reset();
    setBusy(false);
    signedIn(res.user!);
    router.replace(next);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {notice && <Notice tone="success">{notice}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Field label="Email" name="email" type="email" autoComplete="email" required autoFocus />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      <Button type="submit" variant="ember" size="lg" className="h-10 w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />} {busy ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
