// Browser test: resume language switcher (selector, cache, editing, PDF export, failure handling).
// Needs a running app (`npm run dev`), Chrome and the local demo-accounts database (DATABASE_URL). Run: npm run test:resume-lang
// Logs in as a fictional demo account (created and deleted by the test); "saved" state is read from the database.
// Env: BASE_URL (default http://localhost:3000), CHROME_PATH, TEST_OUT (screenshots + PDFs; default: OS temp dir).
// /api/resume/translate is answered by a mock from fixed dictionaries: no AI call, fictional data only.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { cleanup, createUser, preflight, readState } from "./browser.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CHROME = process.env.CHROME_PATH ?? (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
  : process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const OUT = process.env.TEST_OUT ?? path.join(os.tmpdir(), "voxcareer-resume-lang");
const PORT = 9335;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

await preflight();

// ---------- Headless Chrome over CDP (Node's built-in WebSocket)
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(OUT, "profile")}`, "--no-first-run", "--hide-scrollbars", "about:blank"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs;
for (let i = 0; i < 40 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); } catch { await sleep(250); } }
if (!tabs) { console.error(`Chrome didn't start (${CHROME}). Set CHROME_PATH.`); chrome.kill(); process.exit(2); }
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const logs = [];
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
const viewport = (w, h, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
const go = async (p) => { await send("Page.navigate", { url: BASE + p }); await sleep(2500); };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, "base64")); };

// ---------- /api/resume/translate mock. mode: ok | fail (503) | garbage (200 with unusable values)
const EN = {
  "సపోర్ట్ ఇంజనీర్": "Support Engineer", "Divyaa కి 3 సంవత్సరాల సపోర్ట్ అనుభవం ఉంది.": "Divyaa has 3 years of support experience.",
  "విజయవాడ": "Vijayawada", "డెమో కళాశాల": "Demo College", "బి.టెక్": "B.Tech", "ఫేక్‌కార్ప్": "Fakecorp",
  "రోజుకు 40 టికెట్లు పరిష్కరించాను.": "Resolved 40 tickets a day.", "కస్టమర్ సపోర్ట్": "Customer support", "రోజుకు 50 కాల్స్ తీసుకున్నాను.": "Took 50 calls a day.",
};
const HI = {
  "సపోర్ట్ ఇంజనీర్": "सपोर्ट इंजीनियर", "Divyaa కి 3 సంవత్సరాల సపోర్ట్ అనుభవం ఉంది.": "Divyaa के पास 3 साल का सपोर्ट अनुभव है।",
  "విజయవాడ": "विजयवाड़ा", "డెమో కళాశాల": "डेमो कॉलेज", "బి.టెక్": "बी.टेक", "ఫేక్‌కార్ప్": "फेककॉर्प",
  "రోజుకు 40 టికెట్లు పరిష్కరించాను.": "रोज़ 40 टिकट हल किए।", "కస్టమర్ సపోర్ట్": "ग्राहक सहायता", "రోజుకు 50 కాల్స్ తీసుకున్నాను.": "रोज़ 50 कॉल लिए।",
};
let mode = "ok"; const sent = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type)) logs.push(`${d.params.type}: ${d.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300)}`);
  if (d.method === "Runtime.exceptionThrown") logs.push(`exception: ${d.params.exceptionDetails.exception?.description?.slice(0, 300)}`);
  if (d.method === "Fetch.requestPaused") {
    const body = JSON.parse(d.params.request.postData ?? "{}"); sent.push(body);
    const dict = body.language === "hi" ? HI : EN;
    const out = mode === "fail" ? { code: 503, body: { error: "Translation isn't available right now. Your original resume is unchanged: please retry in a minute." } }
      : mode === "garbage" ? { code: 200, body: { translations: Object.fromEntries(body.items.map((i) => [i.id, 42])) } }
        : { code: 200, body: { translations: Object.fromEntries(body.items.filter((i) => dict[i.text]).map((i) => [i.id, dict[i.text]])), unverified: body.items.filter((i) => !dict[i.text]).map((i) => i.id) } };
    send("Fetch.fulfillRequest", { requestId: d.params.requestId, responseCode: out.code, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from(JSON.stringify(out.body)).toString("base64") });
  }
};
await send("Runtime.enable"); await send("Page.enable");
await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/resume/translate*" }] });

// ---------- PDF text extraction: Chrome writes Type0 fonts with ToUnicode CMaps; map each shown glyph back to Unicode.
function pdfText(buf) {
  const src = buf.toString("latin1");
  const objs = new Map();
  for (const m of src.matchAll(/(\d+) 0 obj([\s\S]*?)endobj/g)) {
    const [dict, rest] = m[2].split(/stream\r?\n/);
    let data = null;
    if (rest !== undefined) {
      const raw = Buffer.from(rest.replace(/\r?\nendstream[\s\S]*$/, ""), "latin1");
      try { data = /FlateDecode/.test(dict) ? inflateSync(raw).toString("latin1") : raw.toString("latin1"); } catch { data = null; }
    }
    objs.set(m[1], { dict, data });
  }
  const cmap = (data) => {
    const map = new Map();
    for (const b of data.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, g, u] of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) map.set(parseInt(g, 16), u);
    for (const b of data.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const [, lo, hi, u] of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      for (let g = parseInt(lo, 16), c = parseInt(u, 16); g <= parseInt(hi, 16); g++, c++) map.set(g, c.toString(16).padStart(4, "0"));
    }
    return map;
  };
  const utf16 = (hex) => Buffer.from(hex, "hex").swap16().toString("utf16le");
  // font object number → { glyph map, code width in hex digits }: Type0 fonts use 2-byte codes, Type3/simple fonts 1 byte.
  const fonts = new Map();
  for (const [n, o] of objs) {
    const t = /\/ToUnicode (\d+) 0 R/.exec(o.dict);
    if (t && objs.get(t[1])?.data) fonts.set(n, { map: cmap(objs.get(t[1]).data), width: /\/Subtype\s*\/Type0/.test(o.dict) ? 4 : 2 });
  }
  const names = new Map(); // resource name → font object number
  for (const o of objs.values()) for (const f of o.dict.matchAll(/\/Font\s*<<([^>]*)>>/g)) for (const [, name, n] of f[1].matchAll(/\/([\w.+-]+)\s+(\d+) 0 R/g)) names.set(name, n);
  let text = "";
  for (const o of objs.values()) {
    if (!o.data || !/ T[Jj]\b/.test(o.data)) continue;
    let font = null;
    for (const t of o.data.matchAll(/\/([\w.+-]+)\s+[\d.]+\s+Tf|\[((?:[^\]])*)\]\s*TJ|<([0-9a-fA-F]+)>\s*Tj|\bET\b/g)) {
      if (t[1]) { font = fonts.get(names.get(t[1])); continue; }
      if (!t[2] && !t[3]) { text += "\n"; continue; }
      const hexes = t[3] ? [t[3]] : [...t[2].matchAll(/<([0-9a-fA-F]+)>/g)].map((x) => x[1]);
      const w = font?.width ?? 4;
      for (const h of hexes) for (let i = 0; i < h.length; i += w) { const u = font?.map.get(parseInt(h.slice(i, i + w), 16)); if (u) text += utf16(u); }
      text += " ";
    }
  }
  return text.replace(/[ \t]+/g, " ");
}

// ---------- Fictional Telugu resume for "Divyaa"
const ev2 = { source_quote: "నేను", evidence_status: "explicitly_stated", confidence: 0.9 };
const PROFILE = { source: "live",
  personal: { name: "Divyaa", headline: "సపోర్ట్ ఇంజనీర్", summary: "Divyaa కి 3 సంవత్సరాల సపోర్ట్ అనుభవం ఉంది.", email: "divyaa.demo@example.com", phone: "", location: "విజయవాడ", confirmed: true, evidence: { name: ev2 } },
  education: [{ id: "e1", school: "డెమో కళాశాల", degree: "బి.టెక్", period: "2016 – 2020", detail: "", confirmed: true }],
  experience: [{ id: "x1", role: "సపోర్ట్ ఇంజనీర్", company: "ఫేక్‌కార్ప్", period: "2020 – 2023", bullets: ["రోజుకు 40 టికెట్లు పరిష్కరించాను."], confirmed: true, evidence: ev2 }],
  projects: [], achievements: [], interests: [],
  skills: [{ id: "s1", name: "React", level: 3, kind: "technical", confirmed: true }, { id: "s2", name: "కస్టమర్ సపోర్ట్", level: 0, kind: "soft", confirmed: false }],
  certifications: [{ id: "c1", name: "AWS Cloud Practitioner", issuer: "", year: "2022", confirmed: true }] };
const TRANSCRIPT = [{ id: "l1", speaker: "user", text: "నా పేరు Divyaa", at: 0 }];

const R = []; const ok = (n, c, x = "") => { R.push(`${c ? "PASS" : "FAIL"} ${n}${x ? " :: " + x : ""}`); console.log(R.at(-1)); };
let user;
/** The account's saved copy, once this page has nothing left to save. */
const state = async () => {
  await sleep(200);
  await waitFor(async () => (await ev(`document.querySelector("[data-sync]")?.dataset.sync ?? null`)) === "saved", 8000);
  return readState(user);
};
const preview = () => ev(`document.getElementById("resume-print")?.innerText ?? ""`);
const status = () => ev(`document.querySelector("[aria-live=polite]")?.innerText ?? ""`);
const pick = (label) => ev(`(()=>{const b=[...document.querySelectorAll("[role=radiogroup][aria-label='Resume language'] [role=radio]")].find(b=>b.textContent.trim()===${JSON.stringify(label)});if(!b)return false;b.click();return true})()`);
const click = (re) => ev(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>${re}.test(b.textContent.trim())&&b.checkVisibility());if(!b)return false;b.click();return true})()`);
const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(150); } return false; };
// Key-order-insensitive (the database's jsonb doesn't keep key order).
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const saved = async () => { const s = await state(); return canon([s.profile, s.transcript]); };
const has = (pdfText, s) => pdfText.includes(s.replace(/\s+/g, ""));
/** Clicks Download PDF (print stubbed), then renders the real PDF Chrome would print and reads its text back. */
const exportPdf = async (name) => {
  await ev(`window.__printed=0; window.print=()=>{window.__printed++; window.__title=document.title}`);
  await click(/Download PDF/); await sleep(600);
  const printed = await ev(`window.__printed`), title = await ev(`window.__title ?? ""`);
  const r = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
  const bytes = Buffer.from(r.result?.data ?? "", "base64");
  writeFileSync(path.join(OUT, `${name}.pdf`), bytes);
  // Chrome positions glyphs one by one, so word spaces aren't recoverable: compare without whitespace.
  return { printed, title, bytes, text: pdfText(bytes).replace(/[\s\u0000]+/g, ""), pages: (bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length };
};

await viewport(1440, 900);
user = await createUser({ label: "resume", name: "Divyaa", state: { prefs: { name: "Divyaa", language: "te", goal: "grow", onboarded: true }, profile: PROFILE, template: "modern", transcript: TRANSCRIPT } });
const ORIGINAL = canon([PROFILE, TRANSCRIPT]);
await go("/login?next=%2Fresume");
await ev(`(()=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;for(const [n,v] of Object.entries(${JSON.stringify({ email: user.email, password: user.password })})){const i=document.querySelector('input[name="'+n+'"]');set.call(i,v);i.dispatchEvent(new Event("input",{bubbles:true}))}document.querySelector("form button[type=submit]").click()})()`);
if (!(await waitFor(async () => (await ev("location.pathname")) === "/resume" && (await preview()).includes("Divyaa"), 15000))) ok("login as the demo account", false);

// ---------- Selector + original
ok("selector: four options near the preview", await ev(`[...document.querySelectorAll("[role=radiogroup][aria-label='Resume language'] [role=radio]")].map(b=>b.textContent.trim()).join("|")`) === "English|తెలుగు|हिन्दी|Original language");
let p = await preview();
ok("original: unchanged Telugu resume", p.includes("Divyaa") && p.includes("రోజుకు 40 టికెట్లు పరిష్కరించాను.") && /Experience/i.test(p), p.slice(0, 80));
ok("original: no translation request", sent.length === 0);
let pdf = await exportPdf("resume-original");
ok("pdf original: exported, name exact", pdf.printed === 1 && pdf.title === "Divyaa_Resume" && has(pdf.text, "Divyaa") && /[\u0C00-\u0C7F]/.test(pdf.text) && pdf.pages === 1, pdf.text.slice(0, 120));

// ---------- English
await pick("English");
ok("english: preview updates", await waitFor(async () => (await preview()).includes("Resolved 40 tickets a day.")));
p = await preview();
ok("english: sections translated, facts kept", ["Support Engineer", "Divyaa has 3 years of support experience.", "Fakecorp", "Demo College", "B.Tech", "Vijayawada", "2016 – 2020", "AWS Cloud Practitioner", "React", "divyaa.demo@example.com"].every((s) => p.includes(s)) && !/[\u0C00-\u0C7F]/.test(p), p.slice(0, 200));
ok("english: name exactly 'Divyaa'", /^Divyaa$/m.test(p));
ok("english: unconfirmed item still hidden (confirmed rule)", !p.includes("Customer support"));
ok("english: one request; name and English text not sent; name passed as keep-term", sent.length === 1 && sent[0].language === "en" && !sent[0].items.some((i) => ["Divyaa", "React", "AWS Cloud Practitioner", "2016 – 2020", "divyaa.demo@example.com"].includes(i.text)) && JSON.stringify(sent[0].keep) === '["Divyaa"]', JSON.stringify(sent[0]?.keep));
ok("preservation: profile and transcript untouched", (await saved()) === ORIGINAL);
let s = await state();
ok("preservation: translations stored separately", s.resumeTranslations?.en?.["సపోర్ట్ ఇంజనీర్"] === "Support Engineer" && s.resumeLang === "en");
pdf = await exportPdf("resume-en");
ok("pdf english: real one-page PDF, English text, name exact", pdf.printed === 1 && pdf.title === "Divyaa_Resume_EN" && pdf.bytes.subarray(0, 5).toString() === "%PDF-" && pdf.pages === 1
  && has(pdf.text, "Divyaa") && has(pdf.text, "Divyaa has 3 years of support experience.") && has(pdf.text, "Resolved 40 tickets a day.") && !/[\u0C00-\u0C7F]/.test(pdf.text), pdf.text.slice(0, 160));

// ---------- Cache
await pick("Original language"); await sleep(300);
ok("switch back: original shown instantly", (await preview()).includes("రోజుకు 40"));
await pick("English"); await sleep(1200);
ok("cache: English again without a new request", (await preview()).includes("Resolved 40") && sent.length === 1, `requests=${sent.length}`);
await go("/resume");
ok("cache: survives reload, still English, no request", (await preview()).includes("Resolved 40") && sent.length === 1);

await ev(`document.querySelector("input[type=checkbox]").click()`); await sleep(400);
ok("include unconfirmed: translated too", (await preview()).includes("Customer support"));
await ev(`document.querySelector("input[type=checkbox]").click()`); await sleep(300);

// ---------- Editing stays on the original; only the changed text is re-translated
await ev(`(()=>{const t=[...document.querySelectorAll("textarea")].at(-1); const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set; set.call(t,"రోజుకు 50 కాల్స్ తీసుకున్నాను."); t.dispatchEvent(new Event("input",{bubbles:true}))})()`);
ok("edit: translated preview follows", await waitFor(async () => (await preview()).includes("Took 50 calls a day.")));
s = await state();
ok("edit: original profile holds the edit in Telugu", s.profile.experience[0].bullets[0] === "రోజుకు 50 కాల్స్ తీసుకున్నాను.");
ok("edit: only the changed text was sent", sent.length === 2 && sent[1].items.length === 1, JSON.stringify(sent.at(-1)?.items));
ok("edit: stale translation dropped from cache", !("రోజుకు 40 టికెట్లు పరిష్కరించాను." in s.resumeTranslations.en));
const EDITED = await saved();

// ---------- Failures never corrupt the original
mode = "fail"; await pick("हिन्दी");
ok("failure: clear error with retry", await waitFor(async () => /Translation isn.t available right now/.test(await status()) && /Retry translation/.test(await status())));
p = await preview();
ok("failure: original resume still shown", p.includes("Divyaa") && p.includes("రోజుకు 50 కాల్స్ తీసుకున్నాను."));
const n = sent.length; await sleep(1500);
ok("failure: no automatic retry loop", sent.length === n);
await ev(`window.__printed=0`); await click(/Download PDF/); await sleep(500);
ok("failure: download blocked (won't export the wrong language)", await ev(`window.__printed`) === 0 && /translation isn.t available/i.test(await ev(`document.body.innerText`)));
s = await state();
ok("failure: profile, transcript and cached English unchanged", (await saved()) === EDITED && !s.resumeTranslations.hi && s.resumeTranslations.en["సపోర్ట్ ఇంజనీర్"] === "Support Engineer");
await go("/resume");
ok("failure: after reload, original data intact", (await saved()) === EDITED);

mode = "ok"; if (!(await click(/Retry translation/))) await pick("हिन्दी");
ok("retry: Hindi resume shown", await waitFor(async () => (await preview()).includes("रोज़ 50 कॉल लिए।")));
p = await preview();
ok("hindi: Hindi headings, name exact", p.includes("अनुभव") && p.includes("कौशल") && /^Divyaa$/m.test(p) && p.includes("Divyaa के पास 3 साल"));
ok("hindi: document language set", await ev(`document.getElementById("resume-print").lang`) === "hi");
pdf = await exportPdf("resume-hi");
ok("pdf hindi: exported, Hindi text, name exact", pdf.printed === 1 && pdf.title === "Divyaa_Resume_HI" && pdf.pages === 1 && has(pdf.text, "Divyaa") && /[\u0900-\u097F]/.test(pdf.text) && !/[\u0C00-\u0C7F]/.test(pdf.text), pdf.text.slice(0, 160));
await shot("resume-hindi");

// Unusable 200 answer: nothing applied, original kept.
mode = "garbage";
const before = await saved(); const teFrom = sent.length;
await pick("తెలుగు"); await sleep(1500);
p = await preview();
s = await state();
ok("garbage response: original text kept, nothing corrupted", (await saved()) === before && p.includes("React") && p.includes("AWS Cloud Practitioner") && Object.values(s.resumeTranslations.te ?? {}).every((v) => v === null));
ok("telugu: Telugu text not re-sent, only English-script items", sent.slice(teFrom).every((r) => r.language === "te" && r.items.every((i) => !/[\u0C00-\u0C7F]/.test(i.text))));
ok("telugu: Telugu headings, name exact", p.includes("అనుభవం") && /^Divyaa$/m.test(p));
pdf = await exportPdf("resume-te");
ok("pdf telugu: exported, name exact", pdf.printed === 1 && pdf.title === "Divyaa_Resume_TE" && pdf.pages === 1 && has(pdf.text, "Divyaa") && /[\u0C00-\u0C7F]/.test(pdf.text), pdf.text.slice(0, 120));
mode = "ok";
await pick("English"); await sleep(600); await shot("resume-english");

// ---------- Mobile layout
await viewport(390, 844, true); await go("/resume");
ok("mobile: selector fits without horizontal scroll", await ev(`document.documentElement.scrollWidth <= innerWidth`));
ok("final: original profile still the user's data", (await saved()) === EDITED);

ok("no console errors", logs.filter((l) => !/Download the React DevTools|Failed to load resource/.test(l)).length === 0, logs.join(" | ").slice(0, 300));
const failed = R.filter((r) => r.startsWith("FAIL")).length;
console.log(`${R.length - failed} passed, ${failed} failed (screenshots and PDFs: ${OUT})`);
ws.close(); chrome.kill(); await cleanup(); process.exit(failed ? 1 : 0);
