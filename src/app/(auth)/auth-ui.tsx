"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, FlaskConical } from "lucide-react";
import { Logo } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-8 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-medium">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}
          <DemoNotice />
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-8 text-sm text-muted-foreground">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

/** Says plainly what these accounts are (and aren't). */
export function DemoNotice() {
  return (
    <p className="mt-5 flex gap-2 rounded-lg border border-border bg-secondary/50 p-3 text-xs text-muted-foreground">
      <FlaskConical className="mt-0.5 size-3.5 shrink-0" />
      <span><span className="font-medium text-foreground">Demo accounts.</span> For trying VOXCAREER only: emails aren&apos;t verified and there&apos;s no password recovery. Don&apos;t reuse a password from another site, and use sample data.</span>
    </p>
  );
}

export function Field({ label, hint, ...props }: React.ComponentProps<typeof Input> & { label: string; hint?: string }) {
  const id = props.id ?? props.name;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className="h-10" aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Notice({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  const Icon = tone === "error" ? AlertCircle : CheckCircle2;
  return (
    <div role={tone === "error" ? "alert" : "status"}
      className={tone === "error"
        ? "flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        : "flex gap-2 rounded-lg border border-ember/30 bg-ember/10 p-3 text-sm"}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="font-medium text-foreground underline-offset-4 hover:underline">{children}</Link>;
}

/** Same rule as the server (src/lib/server/accounts.ts): 8+ characters with letters and digits. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Use both letters and numbers.";
  return null;
}

/** Posts the form to an auth route. Errors come back already worded for people. */
export async function postAuth(path: string, body: Record<string, unknown>) {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (!res.ok) return { error: (data?.error as string) ?? "Something went wrong. Please try again." };
    return {
      user: data.user as { id: string; email: string; name: string },
      role: typeof data?.role === "string" ? data.role : undefined,
    };
  } catch {
    return { error: "Couldn't reach the server. Check your connection and try again." };
  }
}
