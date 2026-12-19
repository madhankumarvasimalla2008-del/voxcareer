// DEMO accounts: name + email + password, no email verification. Server-only; no Next.js imports, so
// scripts/check-db.ts can test it against a real database. Every data function takes the user id that
// the session cookie resolved to: a user can only ever reach their own rows.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";
import type pg from "pg";
import { z } from "zod";
import { DEFAULT, toRow, type ProfileRow } from "../cloud";
import { HttpError } from "./elevenlabs";

const scrypt = (pw: string, salt: Buffer, len: number, o: ScryptOptions) =>
  new Promise<Buffer>((res, rej) => scryptCb(pw, salt, len, o, (e, k) => (e ? rej(e) : res(k))));

// ---------------------------------------------------------------- passwords (scrypt, per-password salt)
const N = 16384, R = 8, P = 1, LEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, LEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const key = await scrypt(password, Buffer.from(salt, "base64"), expected.length, { N: +n, r: +r, p: +p });
  return timingSafeEqual(key, expected);
}

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
let dummy: Promise<string> | undefined;

// ---------------------------------------------------------------- input rules
export const Credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
});
export const Registration = Credentials.extend({
  name: z.string().trim().min(1, "Tell us your name.").max(80, "Use 80 characters or fewer."),
  password: z.string().min(8, "Use at least 8 characters.").max(200)
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Use both letters and numbers."),
});

export type DemoUser = { id: string; email: string; name: string };

// ---------------------------------------------------------------- users
export async function createUser(pool: pg.Pool, input: z.infer<typeof Registration>): Promise<DemoUser> {
  const hash = await hashPassword(input.password);
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<DemoUser>(
      "insert into demo_users (email, name, password_hash) values ($1, $2, $3) returning id, email, name",
      [input.email, input.name, hash],
    );
    const row = toRow({ ...DEFAULT, prefs: { ...DEFAULT.prefs, name: input.name } });
    await client.query("insert into demo_profiles (user_id, prefs) values ($1, $2)", [rows[0].id, row.prefs]);
    await client.query("commit");
    return rows[0];
  } catch (e) {
    await client.query("rollback");
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "An account with this email already exists. Log in instead.");
    throw e;
  } finally {
    client.release();
  }
}

/** The user for these credentials, or null. Same work whether or not the email exists. */
export async function checkCredentials(pool: pg.Pool, email: string, password: string): Promise<DemoUser | null> {
  const { rows } = await pool.query<DemoUser & { password_hash: string }>(
    "select id, email, name, password_hash from demo_users where lower(email) = lower($1)", [email]);
  const user = rows[0];
  const ok = await verifyPassword(password, user?.password_hash ?? (await (dummy ??= hashPassword("not-a-real-password-1"))));
  return user && ok ? { id: user.id, email: user.email, name: user.name } : null;
}

export async function deleteUser(pool: pg.Pool, userId: string): Promise<void> {
  await pool.query("delete from demo_users where id = $1", [userId]); // sessions, profile, interviews cascade
}

// ---------------------------------------------------------------- sessions (random token in the cookie, its hash in the database)
export const SESSION_DAYS = 30;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(pool: pg.Pool, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await pool.query("delete from demo_sessions where user_id = $1 and expires_at < now()", [userId]); // tidy expired ones
  await pool.query("insert into demo_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))",
    [hashToken(token), userId, SESSION_DAYS]);
  return token;
}

export async function userForToken(pool: pg.Pool, token: string | undefined): Promise<DemoUser | null> {
  if (!token || token.length > 100) return null;
  const { rows } = await pool.query<DemoUser>(
    `select u.id, u.email, u.name from demo_sessions s join demo_users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`, [hashToken(token)]);
  return rows[0] ?? null;
}

export async function deleteSession(pool: pg.Pool, token: string | undefined): Promise<void> {
  if (token) await pool.query("delete from demo_sessions where token_hash = $1", [hashToken(token)]);
}

// ---------------------------------------------------------------- career workspace
const COLUMNS = "prefs, profile, template, transcript, resume_lang, resume_translations, workspace, version";

/** The shape the client may save. Loose inside (the app owns the details), strict at the top level. */
export const RowInput = z.object({
  prefs: z.record(z.string(), z.unknown()),
  profile: z.record(z.string(), z.unknown()).nullable(),
  template: z.enum(["classic", "modern", "minimal"]),
  transcript: z.array(z.unknown()),
  resume_lang: z.enum(["original", "en", "te", "hi"]),
  resume_translations: z.record(z.string(), z.unknown()),
  workspace: z.record(z.string(), z.unknown()),
}).strict();
export const MAX_ROW_BYTES = 2_000_000;

export type StoredRow = ProfileRow & { version: number };

export async function getRow(pool: pg.Pool, userId: string): Promise<StoredRow> {
  const { rows } = await pool.query<StoredRow>(`select ${COLUMNS} from demo_profiles where user_id = $1`, [userId]);
  if (rows[0]) return rows[0];
  // Account without a row (shouldn't happen: created with the account). Create it rather than fail.
  const inserted = await pool.query<StoredRow>(
    `insert into demo_profiles (user_id) values ($1) on conflict (user_id) do update set user_id = excluded.user_id returning ${COLUMNS}`, [userId]);
  return inserted.rows[0];
}

/** Saves only if the row is still at `version`. null = someone saved a newer version first (conflict). */
export async function saveRow(pool: pg.Pool, userId: string, row: z.infer<typeof RowInput>, version: number): Promise<number | null> {
  const { rows } = await pool.query<{ version: number }>(
    `update demo_profiles set prefs = $3, profile = $4, template = $5, transcript = $6, resume_lang = $7,
       resume_translations = $8, workspace = $9, version = version + 1, updated_at = now()
     where user_id = $1 and version = $2 returning version`,
    [userId, version, row.prefs, row.profile, row.template, JSON.stringify(row.transcript), row.resume_lang, row.resume_translations, row.workspace],
  );
  return rows[0]?.version ?? null;
}

/** Reset demo data: the workspace back to empty (name kept) and the interview history cleared. The account stays. */
export async function resetData(pool: pg.Pool, userId: string): Promise<StoredRow> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows: [cur] } = await client.query<{ prefs: { name?: string } }>("select prefs from demo_profiles where user_id = $1 for update", [userId]);
    const fresh = toRow({ ...DEFAULT, prefs: { ...DEFAULT.prefs, name: cur?.prefs?.name ?? "" } });
    const { rows } = await client.query<StoredRow>(
      `update demo_profiles set prefs = $2, profile = null, template = $3, transcript = '[]', resume_lang = $4,
         resume_translations = '{}', workspace = $5, version = version + 1, updated_at = now()
       where user_id = $1 returning ${COLUMNS}`,
      [userId, fresh.prefs, fresh.template, fresh.resume_lang, fresh.workspace]);
    await client.query("delete from demo_interviews where user_id = $1", [userId]);
    await client.query("commit");
    return rows[0];
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------- interview history
/** Limits on saving interview history: request size, lines per interview, interviews per account. */
export const MAX_INTERVIEW_BYTES = 512 * 1024;
export const MAX_INTERVIEW_LINES = 2000;
export const MAX_INTERVIEWS_PER_USER = 200;

export async function interviewCount(pool: pg.Pool, userId: string): Promise<number> {
  const { rows } = await pool.query<{ n: number }>("select count(*)::int as n from demo_interviews where user_id = $1", [userId]);
  return rows[0].n;
}

export async function addInterview(pool: pg.Pool, userId: string, conversationId: string | null, kind: "interview" | "migrated", transcript: unknown[]): Promise<void> {
  await pool.query(
    `insert into demo_interviews (user_id, conversation_id, kind, transcript) values ($1, $2, $3, $4)
     on conflict (user_id, conversation_id) do nothing`, [userId, conversationId, kind, JSON.stringify(transcript)]);
}

export async function listInterviews(pool: pg.Pool, userId: string) {
  const { rows } = await pool.query<{ id: string; kind: string; created_at: Date; lines: number }>(
    `select id, kind, created_at, jsonb_array_length(transcript) as lines from demo_interviews
     where user_id = $1 order by created_at desc limit 50`, [userId]);
  return rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() }));
}
