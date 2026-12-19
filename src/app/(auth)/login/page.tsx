"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { defaultRouteForRole, safeNext } from "@/lib/cloud";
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
  const { account, isGuest, authReady, signedIn, enterGuestDemo } = useCareer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rawNext = params.get("next");
  const next = safeNext(rawNext);
  const notice = params.get("deleted") ? "Your demo account and all its data were deleted." : null;

  // Already signed in or in guest demo mode.
  useEffect(() => { if (authReady && (account || isGuest)) router.replace(next); }, [authReady, account, isGuest, next, router]);

  const continueAsGuest = async () => {
    setBusy(true);
    const res = await enterGuestDemo();
    if (res.ok) return location.replace("/dashboard"); // full load: skips any signed-out redirect cached by prefetch
    setBusy(false);
    setError(res.error ?? "Couldn't start the demo.");
  };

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
    // Preserve explicit safe same-origin `next`; otherwise route using the server-verified role.
    router.replace(rawNext ? safeNext(rawNext) : defaultRouteForRole(res.role));
  };

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="space-y-5">
        {notice && <Notice tone="success">{notice}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Email" name="email" type="email" autoComplete="email" required autoFocus />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Button type="submit" variant="ember" size="lg" className="h-10 w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {busy ? "Logging in…" : "Log in"}
        </Button>
      </form>
      <div className="relative flex items-center py-1">
        <div className="h-px flex-1 bg-border" />
        <span className="px-3 text-xs uppercase tracking-wider text-muted-foreground">or</span>
        <div className="h-px flex-1 bg-border" />
      </div>
      <div className="space-y-2">
        <Button type="button" variant="outline" size="lg" className="h-10 w-full font-medium" onClick={continueAsGuest} disabled={busy}>
          Continue as Guest
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Guest Demo: opens the dashboard right away with a fictional sample candidate. Saved in this browser only.
        </p>
      </div>
    </div>
  );
}
