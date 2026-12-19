// HTTP test of the request limits against a running app + LOCAL database (fictional users, deleted afterwards):
// interview history size/line/count limits (413/400) and login/registration rate limiting, including that legitimate
// logins still work. Run: npm run dev (or next start), then npm run test:limits. Env: BASE_URL.
// Each scenario sends its own X-Real-IP (TEST-NET addresses), which the local server trusts like Vercel's edge header,
// so scenarios don't share counters. On Vercel the platform sets that header, so clients can't choose it.
import { randomUUID } from "node:crypto";
import pg from "pg";
import { BASE, cleanup, createUser, preflight, testEmail, testPassword, track, userIdByEmail } from "./browser.mjs";

await preflight();
const pool = new pg.Pool({ connectionString: process.env.STORAGE_DATABASE_URL?.trim() || process.env.DATABASE_URL, max: 2 });
const R = [];
const ok = (name, cond, extra = "") => { R.push(`${cond ? "PASS" : "FAIL"} ${name}${extra && !cond ? " :: " + extra : ""}`); console.log(R.at(-1)); };
const run = randomUUID().slice(0, 6);
let ipSeq = 0;
const newIp = () => `203.0.113.${(parseInt(run, 16) + ++ipSeq) % 250 + 1}`; // TEST-NET-3, unique per scenario
const usedIps = [];

async function post(path, body, { ip, cookie, raw } = {}) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, ...(ip && { "X-Real-IP": ip }), ...(cookie && { Cookie: cookie }) },
    body: raw ?? JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, retryAfter: res.headers.get("retry-after"), cookie: res.headers.getSetCookie().find((c) => c.startsWith("voxcareer_session="))?.split(";")[0] };
}
const login = (u, password, ip) => post("/api/auth/login", { email: u.email, password }, { ip });

try {
  // ---------------------------------------------------------------- interview history limits
  const u1 = await createUser({ label: "lim-int" });
  const ip1 = newIp(); usedIps.push(ip1);
  const s1 = await login(u1, u1.password, ip1);
  ok("setup: login works", s1.status === 200 && !!s1.cookie, String(s1.status));
  const addIv = (body, raw) => post("/api/account/interviews", body, { ip: ip1, cookie: s1.cookie, raw });
  const line = (i) => ({ id: `l${i}`, speaker: "user", text: "Fictional answer.", at: i });

  ok("interview: normal save accepted", (await addIv({ conversationId: `conv_${run}_ok`, kind: "interview", transcript: [line(1), line(2)] })).status === 200);
  const big = await addIv(null, JSON.stringify({ conversationId: `conv_${run}_big`, kind: "interview", transcript: [{ text: "x".repeat(530 * 1024) }] }));
  ok("interview: oversized request → 413 with a clear message", big.status === 413 && /too large to save \(limit 512 KB\)/.test(big.data.error ?? ""), `${big.status} ${big.data.error}`);
  const many = await addIv({ conversationId: `conv_${run}_many`, kind: "interview", transcript: Array.from({ length: 2001 }, (_, i) => ({ t: i })) });
  ok("interview: more than 2,000 lines → 400 with a clear message", many.status === 400 && /at most 2,000 lines/.test(many.data.error ?? ""), `${many.status} ${many.data.error}`);
  const exactly = await addIv({ conversationId: `conv_${run}_2000`, kind: "interview", transcript: Array.from({ length: 2000 }, (_, i) => ({ t: i })) });
  ok("interview: exactly 2,000 lines accepted", exactly.status === 200, String(exactly.status));
  ok("interview: malformed JSON → 400", (await addIv(null, "{not json")).status === 400);
  ok("interview: empty transcript → 400", (await addIv({ conversationId: `conv_${run}_empty`, kind: "interview", transcript: [] })).status === 400);
  await pool.query(`insert into demo_interviews (user_id, conversation_id, kind, transcript)
    select $1, 'seed_' || g, 'interview', '[{"t":1}]'::jsonb
    from generate_series(1, 200 - (select count(*)::int from demo_interviews where user_id = $1)) g`, [u1.id]); // fill to exactly 200
  const n200 = Number((await pool.query("select count(*)::int as n from demo_interviews where user_id = $1", [u1.id])).rows[0].n);
  ok("interview: account now holds exactly 200 (199 → 200th was accepted)", n200 === 200, String(n200));
  const full = await addIv({ conversationId: `conv_${run}_201`, kind: "interview", transcript: [line(1)] });
  ok("interview: 201st interview → 400 'history is full'", full.status === 400 && /history is full \(200 saved interviews\)/.test(full.data.error ?? ""), `${full.status} ${full.data.error}`);
  const list = await fetch(BASE + "/api/account/interviews", { headers: { Cookie: s1.cookie } });
  ok("interview: history still readable when full", list.status === 200);

  // ---------------------------------------------------------------- failed-login limit (per email + IP)
  const u2 = await createUser({ label: "lim-fail" }), u3 = await createUser({ label: "lim-other" });
  const ip2 = newIp(), ip2b = newIp(); usedIps.push(ip2, ip2b);
  const wrong = [];
  for (let i = 0; i < 8; i++) wrong.push((await login(u2, "Wrong12345", ip2)).status);
  ok("failed logins 1–8 → 401", wrong.every((s) => s === 401), wrong.join(","));
  const ninth = await login(u2, "Wrong12345", ip2);
  ok("9th failed login → 429 with Retry-After and a message", ninth.status === 429 && Number(ninth.retryAfter) > 0 && Number(ninth.retryAfter) <= 900 && /Too many failed logins/.test(ninth.data.error ?? ""), `${ninth.status} ${ninth.retryAfter}`);
  ok("blocked: even the right password is refused from that network (no guessing)", (await login(u2, u2.password, ip2)).status === 429);
  ok("legitimate: the same account still logs in from another network", (await login(u2, u2.password, ip2b)).status === 200);
  ok("legitimate: other accounts still log in from the blocked network", (await login(u3, u3.password, ip2)).status === 200);

  // ---------------------------------------------------------------- a successful login clears the failure count
  const u4 = await createUser({ label: "lim-reset" });
  const ip4 = newIp(); usedIps.push(ip4);
  for (let i = 0; i < 5; i++) await login(u4, "Wrong12345", ip4);
  ok("legitimate: login after a few typos works", (await login(u4, u4.password, ip4)).status === 200);
  const after = [];
  for (let i = 0; i < 8; i++) after.push((await login(u4, "Wrong12345", ip4)).status);
  ok("success reset the count: 8 new failures allowed again", after.every((s) => s === 401), after.join(","));

  // ---------------------------------------------------------------- per-IP login cap (all attempts)
  const ip5 = newIp(); usedIps.push(ip5);
  const burst = [];
  for (let i = 0; i < 30; i++) burst.push((await post("/api/auth/login", { email: `nobody-${i}-${run}@example.com`, password: "Whatever123" }, { ip: ip5 })).status);
  ok("30 login attempts from one network → all answered (401)", burst.every((s) => s === 401), burst.filter((s) => s !== 401).join(","));
  const capped = await post("/api/auth/login", { email: u3.email, password: u3.password }, { ip: ip5 });
  ok("31st attempt from that network → 429", capped.status === 429 && /login attempts from your network/.test(capped.data.error ?? ""), String(capped.status));
  ok("other networks unaffected", (await login(u3, u3.password, newIp())).status === 200);

  // ---------------------------------------------------------------- registration cap (per IP)
  const ip6 = newIp(); usedIps.push(ip6);
  const regs = [];
  for (let i = 0; i < 10; i++) {
    const email = testEmail(`lim-reg${i}`);
    const r = await post("/api/auth/register", { name: "Limit Test", email, password: testPassword() }, { ip: ip6 });
    regs.push(r.status); track(await userIdByEmail(email));
  }
  ok("10 registrations from one network → accepted", regs.every((s) => s === 200), regs.join(","));
  const email11 = testEmail("lim-reg10");
  const reg11 = await post("/api/auth/register", { name: "Limit Test", email: email11, password: testPassword() }, { ip: ip6 });
  track(await userIdByEmail(email11));
  ok("11th registration → 429, no account created", reg11.status === 429 && (await userIdByEmail(email11)) === null && /new accounts from your network/.test(reg11.data.error ?? ""), String(reg11.status));
  const elsewhere = testEmail("lim-reg-else");
  const regElse = await post("/api/auth/register", { name: "Limit Test", email: elsewhere, password: testPassword() }, { ip: newIp() });
  track(await userIdByEmail(elsewhere));
  ok("registration from another network still works", regElse.status === 200);
  ok("invalid sign-ups don't use up the limit", (await post("/api/auth/register", { name: "", email: "bad", password: "x" }, { ip: ip6 })).status === 400);

  const { rows } = await pool.query("select key from demo_rate_limits");
  ok("rate-limit table stores hashes only (no IPs or emails)", rows.every((r) => /^[0-9a-f]{64}$/.test(r.key)) && !JSON.stringify(rows).includes("203.0.113"));
} catch (e) {
  ok("test run", false, e instanceof Error ? e.stack : String(e));
} finally {
  await cleanup(); // deletes every test user (cascades to sessions, profiles, interviews)
  await pool.end();
}
const failed = R.filter((r) => r.startsWith("FAIL")).length;
console.log(`${R.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
