// Shared helpers for the browser tests: headless Chrome over CDP, demo accounts in the local database, and
// reading/writing an account's saved copy. Fictional data only; test users are deleted by cleanup().
// Needs: the app running (npm run dev), Chrome, and DATABASE_URL in .env.local pointing at a LOCAL database.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJiti } from "jiti";
import pg from "pg";

try { process.loadEnvFile(".env.local"); } catch {}
export const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CHROME = process.env.CHROME_PATH ?? (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
  : process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const jiti = createJiti(import.meta.url);
const { toRow, fromRow, DEFAULT } = await jiti.import("../../src/lib/cloud.ts");
const accounts = await jiti.import("../../src/lib/server/accounts.ts");
const { databaseUrl } = await jiti.import("../../src/lib/server/db.ts");
export { DEFAULT };

// ---------------------------------------------------------------- preflight
let pool;
export async function preflight() {
  try { await fetch(BASE); } catch { fail(`App not reachable at ${BASE}. Start it with "npm run dev" first.`); }
  const url = databaseUrl();
  if (!url) fail("STORAGE_DATABASE_URL or DATABASE_URL isn't set in .env.local (see README: Demo accounts).");
  if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && process.env.ALLOW_REMOTE_DB_TEST !== "1") fail("Browser tests create and delete users: they only run against a local database.");
  pool = new pg.Pool({ connectionString: url, max: 3 });
  try { await pool.query("select 1 from demo_users limit 1"); } catch { fail("Database not reachable or not migrated: start Docker Postgres and run npm run db:migrate."); }
  // Repeated local runs log in from the same address: start each run with fresh rate-limit counters (local database only).
  if (/@(127\.0\.0\.1|localhost)[:/]/.test(url)) await pool.query("delete from demo_rate_limits").catch(() => {});
}
function fail(msg) { console.error(msg); process.exit(2); }

// ---------------------------------------------------------------- accounts (direct database access: test setup only)
const created = new Set();
export const testEmail = (label) => `e2e-${label}-${randomUUID().slice(0, 8)}@example.com`;
export const testPassword = () => `Pass${randomUUID().slice(0, 8)}9`;

/** A demo account with an optional saved copy. Deleted by cleanup(). */
export async function createUser({ label = "user", name = "Test User", state } = {}) {
  const email = testEmail(label), password = testPassword();
  const user = await accounts.createUser(pool, { email, name, password });
  created.add(user.id);
  const u = { id: user.id, email, password, name };
  if (state) await writeState(u, state);
  return u;
}
export function track(id) { if (id) created.add(id); }
export async function userIdByEmail(email) {
  const { rows } = await pool.query("select id from demo_users where lower(email) = lower($1)", [email]);
  return rows[0]?.id ?? null;
}
export async function cleanup() {
  for (const id of created) await accounts.deleteUser(pool, id).catch(() => {});
  created.clear();
  await pool?.end().catch(() => {});
}

/** Replaces the account's saved copy (as if saved earlier from another device). */
export async function writeState(u, state) {
  const cur = await accounts.getRow(pool, u.id);
  const v = await accounts.saveRow(pool, u.id, toRow({ ...DEFAULT, ...state }), cur.version);
  if (!v) throw new Error("writeState: version conflict");
}
/** The account's saved copy as app state (+ version), or null when the account doesn't exist. */
export async function readState(u) {
  if (!(await userIdByEmail(u.email))) return null;
  const row = await accounts.getRow(pool, u.id);
  return { ...fromRow(row), version: row.version };
}
export const interviews = (u) => accounts.listInterviews(pool, u.id);

// ---------------------------------------------------------------- Chrome
let nextPort = 9400;
/** A headless Chrome with its own profile dir (= its own cookies: a separate "device"). Reuse `profileDir` to reopen it. */
export async function launch(profileDir, { mobile = false } = {}) {
  mkdirSync(profileDir, { recursive: true });
  const port = nextPort++;
  const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`, "--no-first-run", "--hide-scrollbars", "about:blank"]);
  let tabs;
  for (let i = 0; i < 40 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(250); } }
  if (!tabs) { proc.kill(); fail(`Chrome didn't start (${CHROME}). Set CHROME_PATH.`); }
  const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map(), listeners = [], logs = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") logs.push(`error: ${d.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300)}`);
    if (d.method === "Runtime.exceptionThrown") logs.push(`exception: ${d.params.exceptionDetails.exception?.description?.slice(0, 300)}`);
    for (const l of listeners) l(d);
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Runtime.enable"); await send("Page.enable");
  const page = {
    send, logs,
    on: (fn) => listeners.push(fn),
    ev: async (expr) => {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
      return r.result.result.value;
    },
    viewport: (w, h, m = false) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: m }),
    go: async (p, wait = 2500) => { await send("Page.navigate", { url: p.startsWith("http") ? p : BASE + p }); await sleep(wait); },
    path: () => page.ev("location.pathname + location.search"),
    text: () => page.ev("document.body.innerText"),
    shot: async (file) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(file, Buffer.from(r.result.data, "base64")); },
    waitFor: async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* page navigating */ } await sleep(150); } return false; },
    /** Fills inputs by name and submits the form they're in. */
    fill: (values) => page.ev(`(()=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;let f;for(const [n,v] of Object.entries(${JSON.stringify(values)})){const i=[...document.querySelectorAll('input[name="'+n+'"]')].find(e=>e.checkVisibility());if(!i)throw new Error("no input "+n);set.call(i,v);i.dispatchEvent(new Event("input",{bubbles:true}));f=i.form}return !!f})()`),
    // Visible only: Next keeps the previous page's DOM around, hidden.
    submit: () => page.ev(`[...document.querySelectorAll("form button[type=submit]")].find(b=>b.checkVisibility()).click()`),
    click: (re) => page.ev(`(()=>{const b=[...document.querySelectorAll("button,a,[role=menuitem]")].find(b=>${re}.test(b.textContent.trim())&&b.checkVisibility());if(!b)return false;b.click();return true})()`),
    /** The save badge: loading | saving | saved | error | conflict. */
    sync: () => page.ev(`document.querySelector("[data-sync]")?.dataset.sync ?? null`),
    /** Waits until this tab's changes are in the cloud. */
    saved: async (ms = 8000) => { await sleep(200); return page.waitFor(async () => (await page.sync()) === "saved", ms); },
    close: async () => { try { await send("Browser.close"); } catch { /* already gone */ } ws.close(); await sleep(300); proc.kill(); },
  };
  if (mobile) await page.viewport(390, 844, true); else await page.viewport(1280, 900);
  return page;
}

/** Logs in through the real login form. */
export async function login(page, u, next = "/dashboard") {
  await page.go(`/login?next=${encodeURIComponent(next)}`);
  await page.fill({ email: u.email, password: u.password });
  await page.submit();
  return page.waitFor(async () => (await page.path()).startsWith(next.split("?")[0]), 10000);
}

/** Folder for screenshots, PDFs and Chrome profiles (TEST_OUT, or the OS temp dir). */
export const outDir = (name) => { const d = process.env.TEST_OUT ?? path.join(os.tmpdir(), name); mkdirSync(d, { recursive: true }); return d; };
