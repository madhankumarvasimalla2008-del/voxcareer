// Guest demo E2E (headless Chrome): landing "Try Live Demo" → dashboard with the sample candidate, data kept in
// localStorage across reloads, Guest Demo indicator, AI routes accept the guest (probed with invalid input: no paid
// calls), account routes still refuse it, and Exit demo clears everything and returns to the landing page.
// Needs the app running (BASE_URL); works with or without a database. Run: npm run test:guest
import path from "node:path";
import { BASE, launch, outDir, sleep } from "./browser.mjs";

const R = [];
const ok = (name, cond, extra = "") => { R.push(`${cond ? "PASS" : "FAIL"} ${name}${extra && !cond ? " :: " + extra : ""}`); console.log(R.at(-1)); };
const dir = outDir("voxcareer-guest");
const page = await launch(path.join(dir, `chrome-${Date.now()}`));
const visible = (re) => page.ev(`${re}.test(document.body.innerText)`); // innerText = rendered text only (skips hidden pages)
const call = (p, method = "POST", body = "{}") => page.ev(`fetch(${JSON.stringify(p)},{method:${JSON.stringify(method)},headers:{"Content-Type":"application/json"},body:${method === "GET" ? "undefined" : JSON.stringify(body)}}).then(r=>r.status)`);
const guestCookie = async () => (await page.send("Network.getCookies", { urls: [BASE] })).result.cookies.find((c) => c.name === "voxcareer_guest");

try {
  await page.send("Network.enable");
  // ---------------------------------------------------------------- signed out
  await page.go("/dashboard");
  ok("signed out: app pages redirect to login", (await page.path()).startsWith("/login"));
  await page.go("/");
  ok("signed out: AI routes refuse (401)", (await call("/api/resume/translate")) === 401);

  // ---------------------------------------------------------------- enter the demo from the landing page
  ok("landing shows a Try Live Demo button", await visible(/Try Live Demo/));
  await page.click(/^Try Live Demo — no sign-up$/);
  ok("enters the dashboard immediately", await page.waitFor(async () => (await page.path()) === "/dashboard", 10000), await page.path());
  ok("sample candidate is loaded (not empty)", await page.waitFor(() => visible(/Aisha/), 8000));
  ok("Guest Demo indicator visible", await visible(/Guest Demo/));
  await page.shot(path.join(dir, "guest-dashboard.png"));
  const c = await guestCookie();
  ok("guest cookie is httpOnly + SameSite=Lax", !!c && c.httpOnly && c.sameSite === "Lax", JSON.stringify(c));
  ok("guest cookie is not readable by scripts", !(await page.ev("document.cookie")).includes("voxcareer_guest"));
  ok("guest data in localStorage", await page.ev(`!!localStorage.getItem("voxcareer:guest-demo:v1")`));

  // ---------------------------------------------------------------- features
  for (const p of ["/resume", "/interview", "/jobs", "/roadmap", "/settings"]) {
    await page.go(p, 3000);
    ok(`${p}: opens for the guest`, (await page.path()) === p && !(await visible(/Please log in/)), await page.path());
  }
  await page.go("/resume", 3000);
  ok("resume shows the sample candidate", await visible(/Aisha/));
  ok("resume language switcher present", await page.ev(`/Telugu|తెలుగు/.test(document.body.innerText) && /Hindi|हिन्दी/.test(document.body.innerText)`));
  for (const [route, label] of [["/api/resume/translate", "translation"], ["/api/profile", "profile extraction"], ["/api/jobs/search", "job search"]]) {
    const s = await call(route, "POST", "not json");
    ok(`AI route accepts the guest: ${label} (400 on bad input, not 401)`, s === 400, String(s));
  }
  ok("account data refused for the guest (401)", (await call("/api/account", "GET")) === 401);
  ok("interview history refused for the guest (401)", (await call("/api/account/interviews", "GET")) === 401);

  // ---------------------------------------------------------------- changes persist in this browser
  await page.go("/settings", 3000);
  ok("settings shows guest settings, not account settings", (await visible(/Demo settings/)) && !(await visible(/Delete demo account/)));
  await page.ev(`(()=>{const i=[...document.querySelectorAll("input")].find(e=>e.checkVisibility());const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(i,"Judge Tester");i.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await page.click(/^Save$/); await sleep(500);
  await page.go("/dashboard", 3500);
  await page.go("/settings", 3500); // two full page loads: the value comes back from localStorage
  ok("change survives reloads (localStorage)", await page.waitFor(async () => (await page.ev(`document.getElementById("display-name")?.value`)) === "Judge Tester", 6000));
  await page.go("/dashboard", 3000);
  ok("no beforeunload/unsaved prompt state for guests", (await page.ev(`document.querySelector("[data-sync]")?.dataset.sync ?? "none"`)) === "none");

  // ---------------------------------------------------------------- exit
  await page.click(/^Exit demo$/);
  ok("exit returns to the landing page", await page.waitFor(async () => (await page.path()) === "/", 8000), await page.path());
  await sleep(500);
  ok("guest localStorage cleared", await page.ev(`localStorage.getItem("voxcareer:guest-demo:v1") === null`));
  ok("guest cookie cleared", !(await guestCookie()));
  ok("AI routes refuse again (401)", (await call("/api/resume/translate")) === 401);
  await page.go("/dashboard");
  ok("app pages redirect to login again", (await page.path()).startsWith("/login"));

  // ---------------------------------------------------------------- login page entry
  await page.click(/^Continue as Guest$/);
  ok("login page 'Continue as Guest' enters the dashboard", await page.waitFor(async () => (await page.path()) === "/dashboard", 10000), await page.path());
  ok("fresh sample after exit (old changes gone)", await page.waitFor(() => visible(/Aisha/), 6000)
    && (await page.ev(`JSON.parse(localStorage.getItem("voxcareer:guest-demo:v1")).prefs.name`)) !== "Judge Tester");
  await page.click(/^Exit demo$/); await sleep(800);

  const errs = page.logs.filter((l) => !/401|Failed to load resource/.test(l));
  ok("no client exceptions", errs.length === 0, errs.slice(0, 3).join(" | "));
} catch (e) {
  ok("test run", false, e instanceof Error ? e.stack : String(e));
} finally {
  await page.close();
}
const failed = R.filter((r) => r.startsWith("FAIL")).length;
console.log(`${R.length - failed} passed, ${failed} failed (screenshots: ${dir})`);
process.exit(failed ? 1 : 0);
