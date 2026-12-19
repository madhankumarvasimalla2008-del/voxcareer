// Browser test: demo accounts end to end against the local Docker Postgres.
// Registration, migration of a pre-accounts browser copy, persistence after reopening the browser, a second
// device, conflict handling, user isolation, resume translation + PDF after login, logout, wrong password,
// a forged session cookie, and the settings actions (name, clear session, reset demo data, delete demo account).
// Run: docker Postgres + npm run db:migrate, npm run dev, then npm run test:accounts. Fictional data only; test users are deleted.
// /api/resume/translate is answered by a mock (no AI call); its sign-in check is tested for real first.
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BASE, cleanup, createUser, interviews, launch, login, outDir, preflight, readState, sleep, testEmail, testPassword, track, userIdByEmail } from "./browser.mjs";

await preflight();
const OUT = outDir("voxcareer-accounts");
for (const d of ["device1", "device2"]) rmSync(path.join(OUT, d), { recursive: true, force: true });

const R = [];
const ok = (name, cond, extra = "") => { R.push(`${cond ? "PASS" : "FAIL"} ${name}${extra && !cond ? " :: " + extra : ""}`); console.log(R.at(-1)); };

// Fictional pre-accounts data in this browser (what an existing user had in localStorage).
const LEGACY = {
  prefs: { name: "Test Migrant", language: "te", goal: "grow", onboarded: true },
  profile: {
    source: "live",
    personal: { name: "Test Migrant", headline: "సపోర్ట్ ఇంజనీర్", summary: "", email: "", phone: "", location: "విజయవాడ", confirmed: true },
    education: [], projects: [], achievements: [], certifications: [], interests: [],
    experience: [{ id: "x1", role: "సపోర్ట్ ఇంజనీర్", company: "డెమో కంపెనీ", period: "2020 – 2023", bullets: ["రోజుకు 40 టికెట్లు పరిష్కరించాను."], confirmed: true }],
    skills: [{ id: "s1", name: "React", level: 3, confirmed: true }],
  },
  template: "modern",
  transcript: [{ id: "l1", speaker: "user", text: "నా పేరు Test Migrant", at: 0 }],
  resumeLang: "original",
  resumeTranslations: { en: { "విజయవాడ": "Vijayawada" } }, // already translated earlier: must survive migration
  savedJobs: ["job-legacy"],
};
const EN = { "సపోర్ట్ ఇంజనీర్": "Support Engineer", "డెమో కంపెనీ": "Demo Company", "రోజుకు 40 టికెట్లు పరిష్కరించాను.": "Resolved 40 tickets a day." };

const tap = async (page, selector) => {
  const box = await page.ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  if (!box) return false;
  for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  return true;
};
/** Types a name and presses the Save button next to it. */
const setName = async (page, name) => {
  await page.ev(`(()=>{const i=document.getElementById("display-name");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,${JSON.stringify(name)});i.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await sleep(100);
  return page.ev(`(()=>{const b=document.getElementById("display-name").form.querySelector("button[type=submit]");if(b.disabled)return false;b.click();return true})()`);
};
const nameField = (page) => page.ev(`document.getElementById("display-name")?.value ?? null`);
const api = (page, body) => page.ev(`fetch("/api/resume/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:${JSON.stringify(JSON.stringify(body))}}).then(r=>r.status)`);
const has = (s, t) => s.includes(t);

let d1 = await launch(path.join(OUT, "device1"));
let d2;
try {
  // ---------------------------------------------------------------- signed out
  await d1.go("/");
  let text = await d1.text();
  ok("landing: Log in and Create account when signed out", /\bLog in\b/.test(text) && /Create account/.test(text));
  await d1.go("/resume");
  ok("protected page redirects to login (with return path)", (await d1.path()) === "/login?next=%2Fresume", await d1.path());
  ok("API refuses signed-out callers (401)", (await api(d1, { language: "en", items: [{ id: "t0", text: "x" }] })) === 401);
  await d1.ev(`localStorage.setItem("voxcareer:v1", ${JSON.stringify(JSON.stringify(LEGACY))})`);

  // ---------------------------------------------------------------- registration
  const email = testEmail("reg"), password = testPassword();
  await d1.go("/register");
  ok("register: labelled as a demo account", /Demo accounts\./.test(await d1.text()) && /emails aren.t verified/.test(await d1.text()));
  await d1.fill({ name: "Test Migrant", email, password: "short1", confirm: "short1" });
  await d1.submit(); await sleep(300);
  ok("register: weak password explained", /at least 8 characters/i.test(await d1.text()));
  await d1.fill({ name: "Test Migrant", email, password, confirm: password });
  await d1.submit();
  ok("register: signed in straight away, opens onboarding", await d1.waitFor(async () => (await d1.path()).startsWith("/onboarding")), await d1.path());
  const uid = await userIdByEmail(email); track(uid);
  const u = { id: uid, email, password };
  ok("session cookie is httpOnly (not readable by page scripts)", !(await d1.ev("document.cookie")).includes("voxcareer_session"));
  const cookie = (await d1.send("Network.getCookies", { urls: [BASE] })).result.cookies.find((c) => c.name === "voxcareer_session");
  ok("session cookie: httpOnly, SameSite=Lax, ~30 days", cookie?.httpOnly && cookie.sameSite === "Lax" && cookie.expires * 1000 - Date.now() > 29 * 86_400_000, JSON.stringify({ ...cookie, value: "hidden" }));

  // ---------------------------------------------------------------- migration of the browser copy
  ok("migration: offered, not automatic", await d1.waitFor(async () => /Move your saved profile into your account\?/.test(await d1.text())));
  let cloud = await readState(u);
  ok("migration: cloud untouched until the user chooses", cloud && cloud.profile === null && cloud.transcript.length === 0);
  text = await d1.text();
  ok("migration: both copies summarised", has(text, "profile for Test Migrant with 2 items") && has(text, "1 resume translation"));
  await d1.click(/^Move to my account$/);
  ok("migration: done", await d1.waitFor(async () => !/Move your saved profile/.test(await d1.text())));
  cloud = await readState(u);
  ok("migration: profile, transcript, translations and jobs in the cloud", JSON.stringify(cloud.profile) !== "null" && cloud.profile.experience[0].company === "డెమో కంపెనీ"
    && cloud.transcript[0]?.text === LEGACY.transcript[0].text && cloud.resumeTranslations.en?.["విజయవాడ"] === "Vijayawada" && cloud.savedJobs[0] === "job-legacy", JSON.stringify(cloud).slice(0, 200));
  ok("migration: transcript added to interview history", (await interviews(u)).some((i) => i.kind === "migrated" && i.lines === 1));
  ok("migration: browser copy removed only after the cloud copy was verified", (await d1.ev(`localStorage.getItem("voxcareer:v1")`)) === null);

  // ---------------------------------------------------------------- signed-in chrome
  await d1.go("/dashboard");
  ok("nav: account menu shows the user's name", await d1.ev(`!!document.querySelector('[aria-label="Account menu for Test Migrant"]')`));
  ok("nav: save status says Saved", (await d1.sync()) === "saved");
  await tap(d1, '[aria-label^="Account menu"]');
  ok("menu: email, settings and log out", await d1.waitFor(async () => { const t = await d1.text(); return has(t, email) && has(t, "Account settings") && has(t, "Log out"); }));
  await d1.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape" });

  // ---------------------------------------------------------------- persistence after closing the browser
  await d1.go("/settings");
  ok("settings: labelled as a demo account", /This is a demo account/.test(await d1.text()));
  await setName(d1, "Test Renamed");
  ok("edit saved to the cloud", (await d1.saved()) && (await readState(u)).prefs.name === "Test Renamed");
  ok("nothing written to localStorage", (await d1.ev(`Object.keys(localStorage).filter(k=>k.startsWith("voxcareer")).join()`)) === "");
  await d1.close();
  d1 = await launch(path.join(OUT, "device1"));
  await d1.go("/settings", 3500);
  ok("reopened browser: still signed in, data loaded from the cloud", (await d1.path()) === "/settings" && (await d1.waitFor(async () => (await nameField(d1)) === "Test Renamed")));

  // ---------------------------------------------------------------- second device + conflict
  d2 = await launch(path.join(OUT, "device2"));
  await d2.go("/settings");
  ok("second device: signed out until it logs in", (await d2.path()).startsWith("/login"));
  ok("second device: login", await login(d2, u, "/settings"));
  ok("second device: same data", await d2.waitFor(async () => (await nameField(d2)) === "Test Renamed"));
  await setName(d2, "Device Two");
  await d2.saved();
  await setName(d1, "Device One"); // device 1 still holds the older version
  ok("stale device: conflict detected instead of overwriting", await d1.waitFor(async () => (await d1.sync()) === "conflict" && /changed on another device/.test(await d1.text())));
  ok("stale device: cloud keeps the newer save", (await readState(u)).prefs.name === "Device Two");
  await d1.click(/^Load latest$/);
  ok("conflict: Load latest shows the other device's version", await d1.waitFor(async () => (await nameField(d1)) === "Device Two" && (await d1.sync()) === "saved"));

  // ---------------------------------------------------------------- resume translation + PDF after login
  ok("API: signed-in caller passes the sign-in check (validation 400, not 401)", (await api(d1, {})) === 400);
  const sent = [];
  await d1.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/resume/translate*" }] });
  d1.on((m) => {
    if (m.method !== "Fetch.requestPaused") return;
    const body = JSON.parse(m.params.request.postData ?? "{}"); sent.push(body);
    const translations = Object.fromEntries(body.items.filter((i) => EN[i.text]).map((i) => [i.id, EN[i.text]]));
    d1.send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from(JSON.stringify({ translations, unverified: [] })).toString("base64") });
  });
  await d1.go("/resume");
  await d1.ev(`[...document.querySelectorAll("[role=radio]")].find(b=>b.textContent.trim()==="English").click()`);
  ok("translation: English resume shown", await d1.waitFor(async () => has(await d1.ev(`document.getElementById("resume-print")?.innerText ?? ""`), "Resolved 40 tickets a day.")));
  ok("translation: migrated translation reused, not re-requested", sent.length === 1 && !sent[0].items.some((i) => i.text === "విజయవాడ"));
  await d1.saved();
  cloud = await readState(u);
  ok("translation: cached in the account, original profile unchanged", cloud.resumeTranslations.en["డెమో కంపెనీ"] === "Demo Company" && cloud.profile.experience[0].company === "డెమో కంపెనీ" && cloud.resumeLang === "en");
  await d1.ev(`window.__printed=0; window.print=()=>{window.__printed++; window.__title=document.title}`);
  await d1.click(/Download PDF/); await sleep(500);
  const pdf = Buffer.from((await d1.send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true })).result?.data ?? "", "base64");
  writeFileSync(path.join(OUT, "resume-en.pdf"), pdf);
  ok("PDF export works after login", (await d1.ev(`window.__printed`)) === 1 && /_EN$/.test(await d1.ev(`window.__title`)) && pdf.subarray(0, 5).toString() === "%PDF-");
  await d1.send("Fetch.disable");

  // ---------------------------------------------------------------- user isolation in the app
  const other = await createUser({ label: "other", name: "Other Person", state: { prefs: { name: "Other Person", language: "en", goal: "", onboarded: true }, profile: { ...LEGACY.profile, personal: { ...LEGACY.profile.personal, name: "Other Person" } } } });
  await tap(d2, '[aria-label^="Account menu"]');
  await d2.waitFor(async () => has(await d2.text(), "Log out"));
  await d2.click(/^Log out$/);
  ok("logout: back to the login page", await d2.waitFor(async () => (await d2.path()).startsWith("/login")));
  await d2.go("/resume");
  ok("logout: app pages need logging in again", (await d2.path()).startsWith("/login"));
  ok("isolation: second user logs in on the same browser", await login(d2, other, "/resume"));
  await d2.waitFor(async () => has(await d2.text(), "Other Person"));
  text = await d2.text();
  ok("isolation: sees only their own data", has(text, "Other Person") && !has(text, "Device Two") && !has(text, "Test Migrant") && !has(text, email));
  const own = await d2.ev(`fetch("/api/account").then(r=>r.json()).then(d=>d.row.prefs.name)`);
  ok("isolation: the API returns only the signed-in user's row", own === "Other Person", own);
  const smuggle = await d2.ev(`fetch("/api/account").then(r=>r.json()).then(d=>fetch("/api/account",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({version:d.row.version,row:{...Object.fromEntries(Object.entries(d.row).filter(([k])=>k!=="version")),user_id:${JSON.stringify(uid)}}})}).then(r=>r.status))`);
  ok("isolation: a save naming another user id is refused (400)", smuggle === 400, String(smuggle));
  ok("isolation: first user's data untouched", (await readState(u)).prefs.name === "Device Two");

  // ---------------------------------------------------------------- logout, wrong password, forged cookie
  await tap(d1, '[aria-label^="Account menu"]');
  await d1.waitFor(async () => has(await d1.text(), "Log out"));
  await d1.click(/^Log out$/);
  ok("logout (device 1)", await d1.waitFor(async () => (await d1.path()).startsWith("/login")));
  ok("logout: session cookie removed", !(await d1.send("Network.getCookies", { urls: [BASE] })).result.cookies.some((c) => c.name === "voxcareer_session"));
  await d1.fill({ email, password: "Wrong12345" });
  await d1.submit();
  ok("login: wrong password refused", await d1.waitFor(async () => /don't match/.test(await d1.text())));
  await d1.send("Network.setCookie", { name: "voxcareer_session", value: "forged-token-value", url: BASE, httpOnly: true });
  await d1.go("/dashboard", 3500);
  ok("forged session cookie: sent back to login, API says 401", (await d1.waitFor(async () => (await d1.path()).startsWith("/login")))
    && (await d1.ev(`fetch("/api/account").then(r=>r.status)`)) === 401);
  ok("login: right password works", await login(d1, u, "/settings"));

  // ---------------------------------------------------------------- settings: clear session, reset demo data, delete demo account
  await d1.waitFor(async () => (await nameField(d1)) === "Device Two");
  await d1.click(/^Clear session$/);
  await d1.saved();
  cloud = await readState(u);
  ok("clear session: transcript gone, profile and history kept", cloud.transcript.length === 0 && cloud.profile !== null && (await interviews(u)).length === 1);
  await d1.click(/^Reset demo data…$/);
  ok("reset demo data: asks first, explains it isn't account deletion", await d1.waitFor(async () => /This is not deleting your account/.test(await d1.text())));
  await d1.click(/^Reset demo data$/);
  await d1.waitFor(async () => !/Reset all demo data\?/.test(await d1.text()));
  cloud = await readState(u);
  ok("reset demo data: profile, translations, jobs and history gone; account and name kept", cloud.profile === null && Object.keys(cloud.resumeTranslations).length === 0
    && cloud.savedJobs.length === 0 && cloud.prefs.name === "Device Two" && (await interviews(u)).length === 0, JSON.stringify(cloud).slice(0, 200));
  ok("reset demo data: still logged in on the settings page", (await d1.path()) === "/settings" && (await d1.sync()) === "saved");
  await d1.click(/^Delete demo account…$/);
  await d1.waitFor(async () => /Delete your demo account permanently\?/.test(await d1.text()));
  ok("delete: disabled until DELETE is typed", await d1.ev(`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Delete demo account").disabled`));
  await d1.ev(`(()=>{const i=document.getElementById("confirm-delete");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,"DELETE");i.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await sleep(200);
  await d1.click(/^Delete demo account$/);
  ok("delete: signed out with confirmation", await d1.waitFor(async () => (await d1.path()) === "/login?deleted=1" && /account and all its data were deleted/.test(await d1.text())), await d1.path());
  ok("delete: user, profile and history gone", (await userIdByEmail(email)) === null && (await readState(u)) === null && (await interviews(u)).length === 0);
  ok("delete: other accounts untouched", (await readState(other))?.prefs.name === "Other Person");
  await d1.fill({ email, password });
  await d1.submit();
  ok("delete: can't log in any more", await d1.waitFor(async () => /don't match/.test(await d1.text())));

  // ---------------------------------------------------------------- mobile
  const m = await launch(path.join(OUT, "mobile"), { mobile: true });
  await m.go("/login");
  ok("mobile: login fits without horizontal scroll", await m.ev(`document.documentElement.scrollWidth <= innerWidth`));
  await m.shot(path.join(OUT, "login-mobile.png"));
  await m.close();
  await d1.shot(path.join(OUT, "login-deleted.png"));

  const expected = /Failed to load resource|401|400/;
  const errs = [...d1.logs, ...d2.logs].filter((l) => !expected.test(l));
  ok("no unexpected console errors", errs.length === 0, errs.join(" | ").slice(0, 300));
} catch (e) {
  ok("test run", false, e instanceof Error ? e.stack : String(e));
} finally {
  await d1?.close(); await d2?.close();
  await cleanup();
}
const failed = R.filter((r) => r.startsWith("FAIL")).length;
console.log(`${R.length - failed} passed, ${failed} failed (screenshots and PDFs: ${OUT})`);
process.exit(failed ? 1 : 0);
