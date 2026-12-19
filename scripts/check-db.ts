// Run: npm run check:db. REAL database test of the demo accounts (src/lib/server/accounts.ts) against
// STORAGE_DATABASE_URL or DATABASE_URL: password hashing, sessions, per-user isolation, save conflicts, reset and delete,
// interview counting, and the Postgres-backed rate limiter (src/lib/server/rate-limit.ts).
// Creates fictional users and deletes them afterwards. Prints TEST SKIPPED without a database URL.
// Refuses a non-local database unless ALLOW_REMOTE_DB_TEST=1 (it writes and deletes test rows).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { addInterview, interviewCount, checkCredentials, createSession, createUser, deleteSession, deleteUser, getRow, hashPassword, listInterviews, resetData, RowInput, saveRow, userForToken, verifyPassword } from "../src/lib/server/accounts";
import { databaseUrl } from "../src/lib/server/db";
import { DEFAULT, toRow } from "../src/lib/cloud";
import { HttpError } from "../src/lib/server/elevenlabs";
import { clear, hit, LOGIN_FAIL, peek, type Rule } from "../src/lib/server/rate-limit";

try { process.loadEnvFile(".env.local"); } catch {}
const url = databaseUrl();
if (!url) { console.log("TEST SKIPPED: STORAGE_DATABASE_URL / DATABASE_URL is not set."); process.exit(0); }
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && process.env.ALLOW_REMOTE_DB_TEST !== "1") {
  console.log("TEST SKIPPED: Database URL isn't a local database (set ALLOW_REMOTE_DB_TEST=1 to run against it).");
  process.exit(0);
}

const pool = new pg.Pool({ connectionString: url, max: 3 });
const run = randomUUID().slice(0, 8);
const created: string[] = [];
// Rate limiter: a test-only rule (unique per run) so real rules' counters are never touched.
const RULE: Rule = { name: `test-${run}`, limit: 3, windowSec: 600 };
const RL_PARTS = [[`203.0.113.${run.length}`, "x@example.com"], ["198.51.100.1", "a@example.com"], ["198.51.100.2", "a@example.com"], ["198.51.100.1", "b@example.com"], ["198.51.100.9"]];
let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); } catch (e) { failures.push(`${name}: ${e instanceof Error ? e.message : e}`); }
}
const newUser = async (label: string, password = "Password123") => {
  const u = await createUser(pool, { email: `db-${label}-${run}@Example.com`.toLowerCase(), name: `Test ${label}`, password });
  created.push(u.id);
  return u;
};
const row = (name: string, extra = {}) => RowInput.parse(toRow({ ...DEFAULT, prefs: { ...DEFAULT.prefs, name }, ...extra }));

try {
  await test("passwords: scrypt with a fresh salt, never stored as typed", async () => {
    const a = await hashPassword("Password123"), b = await hashPassword("Password123");
    assert.match(a, /^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    assert.notEqual(a, b, "unique salt per hash");
    assert.ok(!a.includes("Password123"));
    assert.equal(await verifyPassword("Password123", a), true);
    assert.equal(await verifyPassword("password123", a), false);
    assert.equal(await verifyPassword("Password123", "garbage"), false);
  });

  const a = await newUser("a");
  const b = await newUser("b");

  await test("register: account + empty workspace with the name; email unique ignoring case", async () => {
    const { rows } = await pool.query("select password_hash from demo_users where id = $1", [a.id]);
    assert.ok(rows[0].password_hash.startsWith("scrypt$") && !rows[0].password_hash.includes("Password123"));
    const r = await getRow(pool, a.id);
    assert.equal(r.prefs.name, "Test a");
    assert.equal(r.profile, null);
    assert.equal(r.version, 1);
    await assert.rejects(createUser(pool, { email: a.email.toUpperCase(), name: "Dup", password: "Password123" }),
      (e) => e instanceof HttpError && e.status === 409);
  });

  await test("login: right password only; unknown email looks the same", async () => {
    assert.equal((await checkCredentials(pool, a.email.toUpperCase(), "Password123"))?.id, a.id);
    assert.equal(await checkCredentials(pool, a.email, "Wrong12345"), null);
    assert.equal(await checkCredentials(pool, `nobody-${run}@example.com`, "Password123"), null);
  });

  await test("sessions: random token, only its hash stored; expiry and logout end it", async () => {
    const token = await createSession(pool, a.id);
    assert.ok(token.length >= 40);
    assert.equal((await userForToken(pool, token))?.id, a.id);
    const { rows } = await pool.query("select token_hash from demo_sessions where user_id = $1", [a.id]);
    assert.ok(rows.every((r) => r.token_hash !== token), "token itself not stored");
    assert.equal(await userForToken(pool, token + "x"), null);
    assert.equal(await userForToken(pool, undefined), null);
    await pool.query("update demo_sessions set expires_at = now() - interval '1 minute' where user_id = $1", [a.id]);
    assert.equal(await userForToken(pool, token), null, "expired");
    const t2 = await createSession(pool, a.id);
    await deleteSession(pool, t2);
    assert.equal(await userForToken(pool, t2), null, "logged out");
  });

  await test("isolation: each user's saves touch only their own workspace", async () => {
    const va = await saveRow(pool, a.id, row("A saved", { profile: { personal: { name: "Secret A" } } }), 1);
    assert.equal(va, 2);
    const rb = await getRow(pool, b.id);
    assert.equal(rb.prefs.name, "Test b");
    assert.equal(rb.profile, null, "B doesn't see A's profile");
    await saveRow(pool, b.id, row("B saved"), rb.version);
    assert.equal((await getRow(pool, a.id)).prefs.name, "A saved", "B's save didn't touch A");
  });

  await test("stale version: refused, newer data kept", async () => {
    assert.equal(await saveRow(pool, a.id, row("stale"), 1), null);
    assert.equal((await getRow(pool, a.id)).prefs.name, "A saved");
  });

  await test("save shape is strict at the top level", async () => {
    assert.equal(RowInput.safeParse({ ...row("x"), user_id: b.id }).success, false, "can't smuggle a user id");
    assert.equal(RowInput.safeParse({ ...row("x"), template: "evil" }).success, false);
  });

  await test("interview history: once per conversation, per user", async () => {
    await addInterview(pool, a.id, `conv_${run}`, "interview", [{ text: "hello" }]);
    await addInterview(pool, a.id, `conv_${run}`, "interview", [{ text: "dup" }]);
    await addInterview(pool, b.id, `conv_${run}`, "interview", [{ text: "b's own" }]);
    assert.equal((await listInterviews(pool, a.id)).length, 1);
    assert.equal((await listInterviews(pool, b.id)).length, 1);
  });

  await test("reset demo data: workspace and history emptied, account, login and name kept", async () => {
    const r = await resetData(pool, a.id);
    assert.equal(r.profile, null);
    assert.deepEqual(r.resume_translations, {});
    assert.deepEqual(r.transcript, []);
    assert.equal(r.prefs.name, "A saved");
    assert.equal((await listInterviews(pool, a.id)).length, 0);
    assert.equal((await listInterviews(pool, b.id)).length, 1, "other users untouched");
    assert.equal((await checkCredentials(pool, a.email, "Password123"))?.id, a.id, "can still log in");
  });

  await test("delete account: user, sessions, workspace and history gone; others untouched", async () => {
    const token = await createSession(pool, b.id);
    await deleteUser(pool, b.id);
    created.splice(created.indexOf(b.id), 1);
    assert.equal(await userForToken(pool, token), null);
    assert.equal(await checkCredentials(pool, b.email, "Password123"), null);
    for (const t of ["demo_profiles", "demo_sessions", "demo_interviews"]) {
      assert.equal((await pool.query(`select 1 from ${t} where user_id = $1`, [b.id])).rowCount, 0, t);
    }
    assert.equal((await getRow(pool, a.id)).prefs.name, "A saved");
  });
  await test("interview count is per user (backs the per-account history limit)", async () => {
    const before = await interviewCount(pool, a.id);
    await addInterview(pool, a.id, `count_${run}_1`, "interview", [{ text: "x" }]);
    await addInterview(pool, a.id, `count_${run}_2`, "interview", [{ text: "y" }]);
    assert.equal(await interviewCount(pool, a.id), before + 2);
  });

  await test("rate limit: counts hits atomically and refuses past the limit", async () => {
    const parts = RL_PARTS[0];
    const verdicts = await Promise.all([1, 2, 3, 4, 5].map(() => hit(pool, RULE, parts))); // concurrent: no lost updates
    assert.deepEqual(verdicts.map((v) => v.count).sort((x, y) => x - y), [1, 2, 3, 4, 5]);
    assert.equal(verdicts.filter((v) => v.allowed).length, 3);
    assert.ok(verdicts.every((v) => v.retryAfterSec > 0 && v.retryAfterSec <= 600));
    assert.equal((await peek(pool, RULE, parts)).allowed, false);
    await clear(pool, RULE, parts);
    assert.deepEqual([(await peek(pool, RULE, parts)).count, (await hit(pool, RULE, parts)).allowed], [0, true], "clear resets");
  });

  await test("rate limit: keys are separate (other IP / other email unaffected)", async () => {
    for (let i = 0; i < 4; i++) await hit(pool, RULE, ["198.51.100.1", "a@example.com"]);
    assert.equal((await peek(pool, RULE, ["198.51.100.1", "a@example.com"])).allowed, false);
    assert.equal((await hit(pool, RULE, ["198.51.100.2", "a@example.com"])).allowed, true);
    assert.equal((await hit(pool, RULE, ["198.51.100.1", "b@example.com"])).allowed, true);
  });

  await test("rate limit: a new window starts the count again", async () => {
    const parts = ["198.51.100.9"];
    for (let i = 0; i < 4; i++) await hit(pool, RULE, parts);
    await pool.query("update demo_rate_limits set window_start = window_start - interval '1 hour'"
      + " where key = encode(sha256(convert_to($1, 'UTF8')), 'hex')", [[RULE.name, ...parts].join("\n")]);
    const v = await hit(pool, RULE, parts);
    assert.deepEqual([v.count, v.allowed], [1, true]);
  });

  await test("rate limit: no IP address or email stored, only hashes", async () => {
    await hit(pool, LOGIN_FAIL, ["192.0.2.77", `privacy-${run}@example.com`]);
    const { rows } = await pool.query("select key from demo_rate_limits");
    assert.ok(rows.every((r) => /^[0-9a-f]{64}$/.test(r.key)));
    assert.ok(!JSON.stringify(rows).includes("192.0.2.77") && !JSON.stringify(rows).includes("privacy-"));
    await clear(pool, LOGIN_FAIL, ["192.0.2.77", `privacy-${run}@example.com`]);
  });
} finally {
  for (const id of created) await deleteUser(pool, id).catch(() => {});
  for (const parts of RL_PARTS) await clear(pool, RULE, parts).catch(() => {}); // only this run's test keys
  await pool.end();
}

console.log(`check-db: ${passed} passed`);
if (failures.length) {
  for (const f of failures) console.error(`FAIL ${f}`);
  process.exit(1);
}
