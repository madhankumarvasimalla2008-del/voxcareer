"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { AlertTriangle, Check, CloudOff, Loader2, LogOut, PlayCircle, RefreshCw, Settings } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { hasData, summarize } from "@/lib/cloud";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";

/** The name we greet the user by: what they told us, then their profile, then their email. */
export function useDisplayName() {
  const { account, prefs, profile } = useCareer();
  return prefs.name || account?.name || profile?.personal.name || account?.email || "";
}

export function Avatar({ className }: { className?: string }) {
  const name = useDisplayName();
  const initials = name.split(/[\s@.]+/).filter(Boolean).map((s) => [...s][0]).join("").slice(0, 2).toUpperCase() || "·";
  return <span aria-hidden className={cn("grid size-8 place-items-center rounded-full bg-secondary text-xs font-medium", className)}>{initials}</span>;
}

/** Logs out after saving pending changes; if they can't be saved, says so and offers to log out anyway. */
export function useLogout() {
  const { flush, signOut, isGuest } = useCareer();
  const router = useRouter();
  const out = async () => {
    await signOut();
    router.replace(isGuest ? "/" : "/login"); // the guest demo ends on the landing page
  };
  return async () => {
    if (await flush()) return out();
    toast.error("Your latest changes aren't saved yet", {
      description: "Logging out now would lose them. Try again in a moment.",
      action: { label: "Log out anyway", onClick: () => void out() },
    });
  };
}

export function AccountMenu() {
  const { account, isGuest, exitGuestDemo } = useCareer();
  const router = useRouter();
  const name = useDisplayName();
  const logout = useLogout();
  if (isGuest) {
    return (
      <Button variant="outline" size="sm" aria-label="Exit demo" className="min-h-9 min-w-9" onClick={async () => { await exitGuestDemo(); router.replace("/"); }}>
        <LogOut className="size-3.5" aria-hidden /> <span className="hidden sm:inline">Exit demo</span>
      </Button>
    );
  }
  if (!account) return null;
  const item = "flex w-full cursor-default items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-muted";
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={`Account menu for ${name}`} className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <Avatar />
        <span className="hidden max-w-32 truncate text-sm lg:inline">{name}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-50">
          <Menu.Popup className="w-64 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none">
            <div className="px-2.5 py-2">
              <p className="truncate text-sm font-medium">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{account.email}</p>
            </div>
            <div className="my-1 h-px bg-border" />
            <Menu.LinkItem render={<Link href="/settings" />} className={item}><Settings className="size-4" /> Account settings</Menu.LinkItem>
            <Menu.Item className={item} onClick={() => void logout()}><LogOut className="size-4" /> Log out</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function SyncBadge() {
  const { sync, hydrated, dirty, isGuest } = useCareer();
  if (isGuest) {
    return (
      <span role="status" className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-600 dark:text-amber-400">
        Guest Demo
      </span>
    );
  }
  if (!hydrated) return null;
  const s = sync === "saved" && dirty ? "saving" : sync;
  const view = {
    loading: { icon: <Loader2 className="size-3.5 animate-spin" />, text: "Loading" },
    saving: { icon: <Loader2 className="size-3.5 animate-spin" />, text: "Saving…" },
    saved: { icon: <Check className="size-3.5" />, text: "Saved" },
    error: { icon: <CloudOff className="size-3.5 text-destructive" />, text: "Not saved" },
    conflict: { icon: <AlertTriangle className="size-3.5 text-ember" />, text: "Out of date" },
  }[s];
  return (
    <span role="status" data-sync={s} title={s === "saved" ? "All changes are saved to your account" : undefined}
      className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
      {view.icon} {view.text}
    </span>
  );
}

/** Problems with the cloud copy, shown under the navigation until resolved. */
export function AccountBanners() {
  const { sync, loadError, account, isGuest, exitGuestDemo, refreshFromCloud, keepThisVersion } = useCareer();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const act = (fn: () => Promise<unknown>) => async () => { setBusy(true); try { await fn(); } finally { setBusy(false); } };
  const bar = "mx-auto mt-4 flex w-full max-w-7xl flex-col gap-3 rounded-xl border p-4 text-sm sm:flex-row sm:items-center sm:justify-between";

  if (isGuest) {
    return (
      <div role="status" className={cn(bar, "border-amber-500/30 bg-amber-500/10")}>
        <p><span className="font-semibold">Guest Demo:</span> you&apos;re exploring with a fictional sample candidate. Changes are kept in this browser only, not in an account. Don&apos;t enter real personal details.</p>
        <Button size="sm" variant="outline" onClick={async () => { await exitGuestDemo(); router.replace("/"); }}>Exit demo</Button>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className={cn(bar, "border-destructive/30 bg-destructive/10")}>
        <p>{loadError}</p>
        <Button size="sm" variant="outline" onClick={() => location.reload()}><RefreshCw /> Try again</Button>
      </div>
    );
  }
  if (sync === "conflict") {
    return (
      <div role="alert" className={cn(bar, "border-ember/40 bg-ember/10")}>
        <p><span className="font-medium">Your profile was changed on another device or tab.</span> This tab&apos;s latest changes aren&apos;t saved. Choose which copy to keep.</p>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={act(async () => { if (await refreshFromCloud()) toast.success("Loaded the latest version from your account."); })}>Load latest</Button>
          <Button size="sm" variant="ember" disabled={busy} onClick={act(async () => { await keepThisVersion(); toast.success("Saved this tab's version."); })}>Keep this tab&apos;s version</Button>
        </div>
      </div>
    );
  }
  if (sync === "error" && account) {
    return (
      <div role="alert" className={cn(bar, "border-destructive/30 bg-destructive/10")}>
        <p><span className="font-medium">Your latest changes aren&apos;t saved yet.</span> We keep retrying; keep this tab open until it says Saved.</p>
      </div>
    );
  }
  return null;
}

/** Offers to move a profile saved in this browser (before accounts existed) into the account. Never automatic. */
export function MigrationDialog() {
  const { migration, migrate, postponeMigration, discardBrowserCopy } = useCareer();
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  if (!migration) return null;
  const cloudHasData = hasData(migration.cloud);
  const run = async () => {
    if (await migrate()) toast.success("Your browser data is now saved to your account.");
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !migration.busy) postponeMigration(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Move your saved profile into your account?</DialogTitle>
          <DialogDescription>
            This browser has data from before you had an account. Nothing moves until you choose.
          </DialogDescription>
        </DialogHeader>
        <dl className="space-y-3 text-sm">
          <div className="rounded-lg border border-border p-3">
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">In this browser</dt>
            <dd className="mt-1">{summarize(migration.local)}</dd>
          </div>
          <div className="rounded-lg border border-border p-3">
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">In your account</dt>
            <dd className="mt-1">{summarize(migration.cloud)}</dd>
          </div>
        </dl>
        {cloudHasData && !confirmReplace && (
          <p className="text-sm text-muted-foreground">Your account already has data. Moving the browser copy would <span className="font-medium text-foreground">replace</span> it, so keeping your account data is the safe choice.</p>
        )}
        {confirmReplace && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm">Replace your account&apos;s data with the browser copy? Your account&apos;s current profile and translations will be overwritten. Interview history is kept.</p>
        )}
        {confirmDiscard && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm">Delete the browser copy for good? It isn&apos;t in your account, so it can&apos;t be recovered.</p>
        )}
        {migration.error && <p role="alert" className="text-sm text-destructive">{migration.error}</p>}
        <DialogFooter className="gap-2 sm:justify-between">
          {confirmDiscard ? (
            <>
              <Button variant="outline" onClick={() => setConfirmDiscard(false)}>Cancel</Button>
              <Button variant="destructive" onClick={discardBrowserCopy}>Delete browser copy</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={migration.busy}>Discard browser copy</Button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="outline" onClick={postponeMigration} disabled={migration.busy}>{cloudHasData ? "Keep my account data" : "Not now"}</Button>
                {cloudHasData && !confirmReplace ? (
                  <Button variant="outline" onClick={() => setConfirmReplace(true)} disabled={migration.busy}>Replace with browser copy…</Button>
                ) : (
                  <Button variant={confirmReplace ? "destructive" : "ember"} onClick={run} disabled={migration.busy}>
                    {migration.busy && <Loader2 className="animate-spin" />} {confirmReplace ? "Yes, replace account data" : "Move to my account"}
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Starts the guest demo and opens the dashboard: no account, no database. */
export function GuestDemoButton({ className, size = "lg", label = "Try Live Demo" }: { className?: string; size?: "lg" | "xl"; label?: string }) {
  const { enterGuestDemo } = useCareer();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    const res = await enterGuestDemo();
    // Full page load on purpose: a client navigation reuses the signed-out redirect Next prefetched for /dashboard
    // (router.refresh() only clears the current route), which sent new guests to /login.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (res.ok) return location.assign("/dashboard");
    setBusy(false);
    toast.error(res.error ?? "Couldn't start the demo.");
  };
  return (
    <Button type="button" variant="ember" size={size} className={cn("max-w-full", className)} onClick={start} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <PlayCircle />} {label}
    </Button>
  );
}

/** Landing-page header: Try Live Demo / Log in / Create account, or the account menu when signed in or in the demo. */
export function HeaderAccount() {
  const { account, isGuest, authReady } = useCareer();
  if (!authReady) return <span className="h-9 w-40" aria-hidden />;
  if (account || isGuest) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/dashboard" className={buttonVariants({ size: "lg", className: "rounded-full px-3 sm:px-4" })}>
          <span className="sm:hidden">Dashboard</span><span className="hidden sm:inline">Open dashboard</span>
        </Link>
        <AccountMenu />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "lg", className: "rounded-full px-3" })}>Log in</Link>
      {/* cn(): merges `hidden` over the variant's inline-flex (raw buttonVariants would emit both) */}
      <Link href="/register" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "hidden rounded-full px-4 md:inline-flex")}>Create account</Link>
      {/* Phones: the hero's large Try Live Demo button is right below; keeps the header within 360px */}
      <GuestDemoButton className="hidden rounded-full px-4 sm:inline-flex" label="Try Demo" />
    </div>
  );
}
