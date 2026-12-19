"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudDownload, Eraser, FlaskConical, Loader2, LogOut, MessageSquareText, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/brand";
import { useLogout } from "@/components/account";
import { PageSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearSession } from "@/lib/cloud";
import { useCareer } from "@/lib/store";

type Interview = { id: string; kind: string; created_at: string; lines: number };

export default function SettingsPage() {
  const { hydrated, account, isGuest, prefs, transcript, pendingTranscript, dirty, sync, update, refreshFromCloud, resetDemoData } = useCareer();
  const logout = useLogout();
  const [refreshing, setRefreshing] = useState(false);
  const [confirmRefresh, setConfirmRefresh] = useState(false);
  const [dialog, setDialog] = useState<null | "reset" | "delete">(null);
  const [history, setHistory] = useState<Interview[] | null>(null);
  const [historyTick, setHistoryTick] = useState(0);

  useEffect(() => {
    if (!account) return;
    void fetch("/api/account/interviews", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { interviews: [] }))
      .then((d) => setHistory(d.interviews ?? [])).catch(() => setHistory([]));
  }, [account, historyTick]);

  if (hydrated && isGuest) return <GuestSettings />;
  if (!hydrated || !account) return <PageSkeleton />;

  const refresh = async () => {
    if ((dirty || sync === "conflict") && !confirmRefresh) return setConfirmRefresh(true);
    setRefreshing(true);
    const ok = await refreshFromCloud();
    setRefreshing(false);
    setConfirmRefresh(false);
    setHistoryTick((t) => t + 1);
    if (ok) toast.success("Loaded the latest saved version.");
    else toast.error("Couldn't reach your account. Nothing on this page was changed.");
  };

  const sessionLines = transcript.length + (pendingTranscript?.length ?? 0);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Demo account" title="Account settings" description="Your demo account, your saved data, and what to do with it." />

      <p className="flex gap-2 rounded-xl border border-border bg-secondary/50 p-4 text-sm text-muted-foreground">
        <FlaskConical className="mt-0.5 size-4 shrink-0" />
        <span><span className="font-medium text-foreground">This is a demo account,</span> not a verified identity: the email address was never checked and there&apos;s no password recovery. Use sample data.</span>
      </p>

      <Card className="space-y-5">
        <h2 className="text-lg font-medium">Profile</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <NameForm key={prefs.name} name={prefs.name} onSave={(name) => { update((s) => ({ prefs: { ...s.prefs, name } })); toast.success("Name saved."); }} />
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" className="h-10" value={account.email} readOnly disabled />
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-medium">Saved copy</h2>
            <p className="mt-1 text-sm text-muted-foreground">Your profile, resume, translations and interviews are saved to your demo account and load on any device where you log in.</p>
          </div>
          <Button variant="outline" onClick={refresh} disabled={refreshing} className="shrink-0">
            {refreshing ? <Loader2 className="animate-spin" /> : <CloudDownload />} {confirmRefresh ? "Replace unsaved changes" : "Refresh from cloud"}
          </Button>
        </div>
        {confirmRefresh && <p role="alert" className="text-sm text-destructive">This tab has changes that aren&apos;t saved yet. Refreshing replaces them with the saved copy. Click again to continue.</p>}
      </Card>

      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-medium"><MessageSquareText className="size-5" /> Interview history</h2>
        {history === null ? <Loader2 className="size-4 animate-spin text-muted-foreground" />
          : history.length === 0 ? <p className="text-sm text-muted-foreground">No saved interviews yet. Each live interview is kept here.</p>
            : (
              <ul className="divide-y divide-border text-sm" aria-label="Saved interviews">
                {history.map((h) => (
                  <li key={h.id} className="flex justify-between py-2">
                    <span>{new Date(h.created_at).toLocaleString()}{h.kind === "migrated" ? " · moved from this browser" : ""}</span>
                    <span className="text-muted-foreground">{h.lines} lines</span>
                  </li>
                ))}
              </ul>
            )}
      </Card>

      <Card className="space-y-6">
        <h2 className="text-lg font-medium">Start over</h2>
        <Row icon={<Eraser />} title="Clear current interview session"
          text="Removes the live transcript and any unfinished extraction from this session. Your profile, resume and interview history stay."
          action={<Button variant="outline" disabled={!sessionLines}
            onClick={() => { update(clearSession()); toast.success("Interview session cleared."); }}>Clear session</Button>} />
        <Row icon={<RotateCcw />} title="Reset demo data"
          text="Empties this account: profile, resume, translations, transcripts, interview history and job activity. You stay logged in with the same email and password."
          action={<Button variant="outline" onClick={() => setDialog("reset")}>Reset demo data…</Button>} />
      </Card>

      <Card className="space-y-6 border-destructive/40">
        <h2 className="text-lg font-medium text-destructive">Danger zone</h2>
        <Row icon={<Trash2 />} title="Delete demo account"
          text="Deletes the account itself, its login and all of its data. This can't be undone. To keep the account but start fresh, use Reset demo data."
          action={<Button variant="destructive" onClick={() => setDialog("delete")}>Delete demo account…</Button>} />
      </Card>

      <div className="flex justify-end">
        <Button variant="outline" onClick={() => void logout()}><LogOut /> Log out</Button>
      </div>

      <ResetDialog open={dialog === "reset"} onClose={() => setDialog(null)}
        onConfirm={async () => {
          const ok = await resetDemoData();
          setDialog(null);
          setHistoryTick((t) => t + 1);
          if (ok) toast.success("Demo data reset. Your account is empty and ready for a new interview.");
          else toast.error("Couldn't reset right now. Nothing was changed.");
        }} />
      <DeleteDialog open={dialog === "delete"} onClose={() => setDialog(null)} email={account.email} />
    </div>
  );
}

/** Name with an explicit Save (and Enter): no guessing whether it was kept. */
function NameForm({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [value, setValue] = useState(name);
  const trimmed = value.trim();
  return (
    <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); if (trimmed && trimmed !== name) onSave(trimmed); }}>
      <Label htmlFor="display-name">Name</Label>
      <div className="flex gap-2">
        <Input id="display-name" name="display-name" className="h-10" value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} />
        <Button type="submit" variant="outline" className="h-10" disabled={!trimmed || trimmed === name}>Save</Button>
      </div>
    </form>
  );
}

function Row({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex gap-3">
        <span className="mt-0.5 text-muted-foreground [&_svg]:size-5">{icon}</span>
        <div>
          <h3 className="font-medium">{title}</h3>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{text}</p>
        </div>
      </div>
      <div className="shrink-0 pl-8 sm:pl-0">{action}</div>
    </div>
  );
}

function ResetDialog({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset all demo data?</DialogTitle>
          <DialogDescription>
            Your profile, resume, translations, transcripts, interview history and job activity will be removed. Your account and login stay. This is not deleting your account.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="destructive" disabled={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false); }}>
            {busy && <Loader2 className="animate-spin" />} Reset demo data
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ open, onClose, email }: { open: boolean; onClose: () => void; email: string }) {
  const { deleteAccount } = useCareer();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => { if (!busy) { setTyped(""); setError(null); onClose(); } };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const res = await deleteAccount();
    if (res.ok) return router.replace("/login?deleted=1");
    setError(res.error ?? "Your account couldn't be deleted. Nothing was removed.");
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete your demo account permanently?</DialogTitle>
          <DialogDescription>
            This deletes <span className="font-medium text-foreground">{email}</span>, its login and all of its data: profile, resume, translations, interview history and job activity. It can&apos;t be undone. To keep the account and start fresh, use Reset demo data instead.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-delete">Type DELETE to confirm</Label>
          <Input id="confirm-delete" className="h-10" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" disabled={busy} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
          <Button variant="destructive" onClick={confirm} disabled={typed !== "DELETE" || busy}>
            {busy && <Loader2 className="animate-spin" />} Delete demo account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Guest demo: no account. Data lives in this browser; reset goes back to the sample candidate. */
function GuestSettings() {
  const { prefs, update, resetDemoData } = useCareer();
  const logout = useLogout();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Guest Demo" title="Demo settings" description="You're exploring VOXCAREER as a guest, with a fictional sample candidate." />
      <p className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
        <FlaskConical className="mt-0.5 size-4 shrink-0" />
        <span><span className="font-medium">Guest Demo, no account.</span> Your changes are saved in this browser only and are removed when you exit the demo. Don&apos;t enter real personal details. Create an account to keep your data.</span>
      </p>
      <Card className="space-y-5">
        <h2 className="text-lg font-medium">Profile</h2>
        <NameForm key={prefs.name} name={prefs.name} onSave={(name) => { update((s) => ({ prefs: { ...s.prefs, name } })); toast.success("Name saved in this browser."); }} />
      </Card>
      <Card className="space-y-6">
        <h2 className="text-lg font-medium">Start over</h2>
        <Row icon={<RotateCcw />} title="Reset demo data"
          text="Replaces everything you changed with the original sample candidate, profile and resume."
          action={<Button variant="outline" onClick={async () => {
            if (!confirm) return setConfirm(true);
            await resetDemoData();
            setConfirm(false);
            toast.success("Demo data reset to the sample candidate.");
          }}>{confirm ? "Click again to reset" : "Reset demo data"}</Button>} />
      </Card>
      <div className="flex justify-end">
        <Button variant="outline" onClick={() => void logout()}><LogOut /> Exit demo</Button>
      </div>
    </div>
  );
}
