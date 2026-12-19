"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEMO_PROFILE } from "./demo-data";
import { DEFAULT, fromRow, hasData, isPublicPath, LEGACY_KEY, readLegacy, sameData, toRow, type ProfileRow, type State } from "./cloud";
import { LIST_SECTIONS, type Profile } from "./types";
import type { TranscriptLine } from "./voice/types";

export type { State };
export type Account = { id: string; email: string; name: string };
/** saved: cloud matches this tab · saving · error: last save failed (retrying) · conflict: another device saved first. */
export type SyncStatus = "loading" | "saving" | "saved" | "error" | "conflict";
export type Migration = { local: State; cloud: State; error?: string; busy?: boolean };
type Row = ProfileRow & { version: number };

type Ctx = State & {
  /** The signed-in user's data has been loaded from the database. Pages wait for this. */
  hydrated: boolean;
  /** Whether someone is signed in is known. */
  authReady: boolean;
  account: Account | null;
  isGuest: boolean;
  sync: SyncStatus;
  /** Loading the account's data failed: shown with a retry instead of an empty profile. */
  loadError: string | null;
  update: (patch: Partial<State> | ((s: State) => Partial<State>)) => void;
  loadDemo: () => void;
  /** Re-reads the account from the database, replacing this tab's copy. */
  refreshFromCloud: () => Promise<boolean>;
  /** After a conflict: write this tab's copy over the newer saved copy (explicit user choice). */
  keepThisVersion: () => Promise<void>;
  /** Saves now if there are unsaved changes. true = everything is saved. */
  flush: () => Promise<boolean>;
  dirty: boolean;
  /** Adds a finished live interview to the account's interview history (once per conversation). */
  recordInterview: (conversationId: string, transcript: TranscriptLine[]) => Promise<void>;
  /** Called by the login and register pages once the session cookie is set. */
  signedIn: (account: Account) => void;
  /** Starts the guest demo (server cookie + sample data, or this browser's saved guest copy). false = couldn't start. */
  enterGuestDemo: () => Promise<{ ok: boolean; error?: string }>;
  /** Ends the guest demo and deletes its browser copy. */
  exitGuestDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Clears the demo data on the server (profile, resume, translations, transcript, jobs, interviews). The account stays. */
  resetDemoData: () => Promise<boolean>;
  /** Deletes the demo account and all its data. */
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  /** A pre-accounts copy found in this browser, offered for migration. */
  migration: Migration | null;
  migrate: () => Promise<boolean>;
  postponeMigration: () => void;
  discardBrowserCopy: () => void;
};

const CareerContext = createContext<Ctx | null>(null);
const LATER_KEY = "voxcareer:migration-later"; // sessionStorage: "Not now" lasts until the browser session ends
/** Guest demo data lives only in this browser (localStorage), never in the database. */
const GUEST_KEY = "voxcareer:guest-demo:v1";

const guestState = (): State => ({
  ...DEFAULT,
  prefs: { name: "Aisha Rahman (Demo)", language: "en", goal: "grow", onboarded: true },
  profile: structuredClone(DEMO_PROFILE),
});

const readGuest = (): State | null => {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    return raw ? fromRow(JSON.parse(raw)) : null;
  } catch {
    return null; // storage blocked or unreadable: start from the sample
  }
};
const hasGuestFlag = () => readGuest() !== null;
const clearGuestFlag = () => {
  try { localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ }
};

/** Same-origin JSON call. The session is the httpOnly cookie; nothing secret is held in JavaScript. */
async function api<T = Record<string, unknown>>(path: string, init?: { method?: string; body?: unknown }): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(path, {
      method: init?.method ?? "GET",
      headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
    return { status: res.status, data: (await res.json().catch(() => null)) as T | null };
  } catch {
    return { status: 0, data: null }; // offline / server unreachable
  }
}

/**
 * The signed-in user's career data. The database (demo accounts, see src/lib/server/accounts.ts) is the source of
 * truth: it is loaded on sign-in and every change is saved back (debounced). Saves name the version they started
 * from, so a second device or stale tab can't silently overwrite newer data. Nothing is kept in localStorage, except
 * the guest demo (no account, no database), which lives only in this browser.
 */
export function CareerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(DEFAULT);
  const [account, setAccount] = useState<Account | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [sync, setSync] = useState<SyncStatus>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [migration, setMigration] = useState<Migration | null>(null);
  const version = useRef<number | null>(null);
  const saving = useRef<Promise<boolean> | null>(null);
  const [savedJson, setSavedJson] = useState(""); // what the database holds, as last loaded or saved

  const json = useMemo(() => JSON.stringify(toRow(state)), [state]);
  const dirty = hydrated && !isGuest && json !== savedJson; // guests save to this browser on every change
  // Latest values for async work started from handlers (save, flush): read when it runs, not when it was created.
  const latest = useRef({ json, account, isGuest });
  useEffect(() => { latest.current = { json, account, isGuest }; });

  /** A different user (or none): drop the previous user's data from memory before anything else renders. */
  const accountId = useRef<string | null | undefined>(undefined); // undefined = not checked yet
  const switchAccount = useCallback((next: Account | null) => {
    setAuthReady(true);
    if (next) {
      clearGuestFlag();
      setIsGuest(false);
    }
    if (accountId.current !== undefined && accountId.current === (next?.id ?? null)) return;
    accountId.current = next?.id ?? null;
    version.current = null;
    setSavedJson("");
    setState(DEFAULT);
    setHydrated(false);
    setMigration(null);
    setLoadError(null);
    setSync("loading");
    setAccount(next);
  }, []);

  /** Shows the guest demo in this tab (saved browser copy, else the sample). */
  const showGuest = useCallback(() => {
    const demo = readGuest() ?? guestState();
    try { localStorage.setItem(GUEST_KEY, JSON.stringify(toRow(demo))); } catch { /* still works for this tab */ }
    accountId.current = "guest";
    version.current = null;
    setAccount(null);
    setIsGuest(true);
    setAuthReady(true);
    setMigration(null);
    setLoadError(null);
    setState(demo);
    setSavedJson(JSON.stringify(toRow(demo)));
    setHydrated(true);
    setSync("saved");
  }, []);

  /** The server cookie lets the AI features (extraction, translation, voice, jobs) answer guests. */
  const enterGuestDemo = useCallback(async () => {
    const { status, data } = await api<{ error?: string }>("/api/auth/guest", { method: "POST" });
    if (status !== 200) return { ok: false, error: data?.error ?? "Couldn't start the demo. Check your connection and try again." };
    showGuest();
    return { ok: true };
  }, [showGuest]);

  const exitGuestDemo = useCallback(async () => {
    await api("/api/auth/guest", { method: "DELETE" });
    clearGuestFlag();
    setIsGuest(false);
    switchAccount(null);
  }, [switchAccount]);

  /** The session ended on the server (expired, logged out elsewhere, account deleted): back to login. */
  const sessionEnded = useCallback(() => {
    switchAccount(null);
    if (!isPublicPath(location.pathname)) location.replace(`/login?next=${encodeURIComponent(location.pathname)}`);
  }, [switchAccount]);

  // ---------------------------------------------------------------- who is signed in
  useEffect(() => {
    void api<{ user?: Account; guest?: boolean }>("/api/auth/me").then(({ status, data }) => {
      if (status === 200 && data?.user) return switchAccount(data.user);
      if (status === 200 && data?.guest) return showGuest();
      if (hasGuestFlag()) return void enterGuestDemo().then((r) => { if (!r.ok) sessionEnded(); }); // guest cookie expired: renew it
      if (status === 401) return sessionEnded(); // no session, or an expired/invalid cookie
      switchAccount(null);
      if (!isPublicPath(location.pathname)) setLoadError("Couldn't reach your account. Check your connection and try again.");
    });
  }, [switchAccount, showGuest, enterGuestDemo, sessionEnded]);

  // ---------------------------------------------------------------- load
  const adopt = useCallback((row: Row) => {
    const s = fromRow(row);
    version.current = row.version;
    setSavedJson(JSON.stringify(toRow(s)));
    setState(s);
    setHydrated(true);
    setSync("saved");
    return s;
  }, []);

  useEffect(() => {
    if (!account) return;
    let current = true; // signed out or switched user before the load finished: ignore its result
    void (async () => {
      const { status, data } = await api<{ row: Row }>("/api/account");
      if (!current) return;
      if (status === 401) return sessionEnded();
      if (status !== 200 || !data?.row) {
        setLoadError("Couldn't load your profile. Check your connection and try again.");
        return;
      }
      const cloud = adopt(data.row);
      let legacy: State | null = null;
      try { legacy = sessionStorage.getItem(LATER_KEY) ? null : readLegacy(localStorage.getItem(LEGACY_KEY)); } catch { /* storage blocked */ }
      if (legacy) setMigration({ local: legacy, cloud });
    })();
    return () => { current = false; };
  }, [account, adopt, sessionEnded]);

  // ---------------------------------------------------------------- save
  const save = useCallback((): Promise<boolean> => {
    if (saving.current) return saving.current;
    const { json: snapshot, account: acct, isGuest: guest } = latest.current;
    if (guest || !acct || version.current === null) return Promise.resolve(false);
    const run = (async () => {
      setSync("saving");
      const { status, data } = await api<{ version: number }>("/api/account", { method: "PUT", body: { version: version.current, row: JSON.parse(snapshot) } });
      if (status === 401) { sessionEnded(); return false; }
      if (status === 409) { setSync("conflict"); return false; } // someone saved a newer version first
      if (status !== 200 || !data?.version) { setSync("error"); return false; }
      version.current = data.version;
      setSavedJson(snapshot);
      setSync("saved");
      return true;
    })().finally(() => { saving.current = null; });
    saving.current = run;
    return run;
  }, [sessionEnded]);

  useEffect(() => {
    if (isGuest || !dirty || sync === "conflict" || sync === "saving" || migration) return;
    const t = setTimeout(() => void save(), sync === "error" ? 5000 : 800); // failed saves keep retrying
    return () => clearTimeout(t);
  }, [isGuest, json, dirty, sync, migration, save]);

  // Guest demo: every change goes straight to this browser's copy.
  useEffect(() => {
    if (!isGuest || !hydrated) return;
    try { localStorage.setItem(GUEST_KEY, json); } catch { /* storage full or blocked: the tab keeps working */ }
  }, [isGuest, hydrated, json]);

  // Unsaved changes: ask before the tab closes.
  useEffect(() => {
    if (isGuest || (!dirty && sync !== "saving")) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [isGuest, dirty, sync]);

  const update: Ctx["update"] = useCallback((patch) =>
    setState((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) })), []);

  const refreshFromCloud = async () => {
    if (saving.current) await saving.current;
    const { status, data } = await api<{ row: Row }>("/api/account");
    if (status === 401) { sessionEnded(); return false; }
    if (status !== 200 || !data?.row) return false;
    adopt(data.row);
    return true;
  };

  const keepThisVersion = async () => {
    const { data } = await api<{ row: Row }>("/api/account");
    if (!data?.row) return;
    version.current = data.row.version; // overwrite on purpose: the user chose this tab's copy
    await save();
  };

  const flush = async () => {
    if (latest.current.isGuest) return true;
    if (saving.current) await saving.current;
    if (!dirty) return true;
    return sync === "conflict" ? false : save();
  };

  const recordInterview = useCallback(async (conversationId: string, transcript: TranscriptLine[]) => {
    if (latest.current.isGuest || !latest.current.account || !transcript.length) return;
    const { status } = await api("/api/account/interviews", { method: "POST", body: { conversationId, kind: "interview", transcript } });
    if (status !== 200) console.warn(`[account] interview history not saved (${status})`); // the transcript is still on the profile
  }, []);

  const signOut = async () => {
    if (latest.current.isGuest) return exitGuestDemo();
    await api("/api/auth/logout", { method: "POST" });
    try { sessionStorage.removeItem(LATER_KEY); } catch { /* ignore */ }
    switchAccount(null);
  };

  const resetDemoData = async () => {
    if (latest.current.isGuest) { // back to the sample profile, in this browser only
      setState(guestState());
      return true;
    }
    if (saving.current) await saving.current;
    const { status, data } = await api<{ row: Row }>("/api/account/reset", { method: "POST", body: { confirm: "RESET" } });
    if (status === 401) { sessionEnded(); return false; }
    if (status !== 200 || !data?.row) return false;
    adopt(data.row);
    return true;
  };

  const deleteAccount = async () => {
    if (latest.current.isGuest) return { ok: false, error: "The guest demo has no account to delete." };
    const { status, data } = await api<{ error?: string }>("/api/account", { method: "DELETE", body: { confirm: "DELETE" } });
    if (status !== 200) return { ok: false, error: data?.error ?? "Couldn't reach the server. Nothing was deleted." };
    try { sessionStorage.removeItem(LATER_KEY); } catch { /* ignore */ }
    switchAccount(null);
    return { ok: true };
  };

  // ---------------------------------------------------------------- migration from the pre-accounts browser copy
  const migrate = async () => {
    if (!account || !migration) return false;
    setMigration({ ...migration, busy: true, error: undefined });
    try {
      const local = migration.local;
      const next: State = { ...local, prefs: { ...local.prefs, name: local.prefs.name || state.prefs.name } };
      if (saving.current) await saving.current;
      const cur = await api<{ row: Row }>("/api/account");
      if (!cur.data?.row) throw new Error(`load ${cur.status}`);
      const put = await api<{ version: number }>("/api/account", { method: "PUT", body: { version: cur.data.row.version, row: toRow(next) } });
      if (put.status !== 200) throw new Error(`save ${put.status}`);
      // Verify before touching the browser copy: what's saved must be what was in the browser.
      const back = await api<{ row: Row }>("/api/account");
      if (!back.data?.row) throw new Error(`verify ${back.status}`);
      const saved = fromRow(back.data.row);
      if (!sameData(saved.profile, next.profile) || !sameData(saved.resumeTranslations, next.resumeTranslations) || !sameData(saved.transcript, next.transcript)) {
        throw new Error("verification failed");
      }
      if (next.transcript.length) {
        await api("/api/account/interviews", { method: "POST", body: { conversationId: null, kind: "migrated", transcript: next.transcript } }); // best effort: also on the profile
      }
      adopt(back.data.row);
      try { localStorage.removeItem(LEGACY_KEY); } catch { /* harmless: the data is now in the account */ }
      setMigration(null);
      return true;
    } catch (e) {
      console.warn("[account] migration failed:", e instanceof Error ? e.message : "unknown");
      setMigration((m) => m && { ...m, busy: false, error: "Couldn't move your data. Nothing was changed: your browser copy and your account are both as they were. Please try again." });
      return false;
    }
  };

  const postponeMigration = () => {
    try { sessionStorage.setItem(LATER_KEY, "1"); } catch { /* ignore */ }
    setMigration(null);
  };

  const discardBrowserCopy = () => {
    try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
    setMigration(null);
  };

  return (
    <CareerContext.Provider
      value={{
        ...state,
        hydrated, authReady, account, isGuest, sync, loadError, dirty,
        update,
        loadDemo: () =>
          update((s) => ({
            profile: structuredClone(DEMO_PROFILE), // carries source: "demo"
            prefs: { ...s.prefs, name: s.prefs.name || "Aisha", onboarded: true },
          })),
        refreshFromCloud, keepThisVersion, flush, recordInterview, signedIn: switchAccount, enterGuestDemo, exitGuestDemo, signOut,
        resetDemoData, deleteAccount,
        migration, migrate, postponeMigration, discardBrowserCopy,
      }}
    >
      {children}
    </CareerContext.Provider>
  );
}

export function useCareer() {
  const ctx = useContext(CareerContext);
  if (!ctx) throw new Error("useCareer must be used inside <CareerProvider>");
  return ctx;
}

/** Whether the account holds anything (used to warn before replacing it). */
export { hasData };

/** Personal info plus every list item. */
export function allItems(p: Profile) {
  return [p.personal, ...LIST_SECTIONS.flatMap((k) => p[k] as { confirmed: boolean }[])];
}

/** Share of items the user has confirmed, 0–100. */
export function completion(p: Profile | null) {
  if (!p) return 0;
  const items = allItems(p);
  return Math.round((items.filter((i) => i.confirmed).length / items.length) * 100);
}
