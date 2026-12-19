// Login/registration rate limiting backed by Postgres (Neon in production), so the limits hold across every
// serverless instance (an in-memory counter would reset per instance). Fixed windows, one atomic upsert per hit.
// Keys are hashed: no IP address or email is stored. No Next.js imports, so scripts/check-db.ts tests it directly.
import { createHash } from "node:crypto";
import type pg from "pg";

export type Rule = { name: string; limit: number; windowSec: number };

/** Every login attempt from one IP (generous: shared networks). */
export const LOGIN_IP: Rule = { name: "login-ip", limit: 30, windowSec: 15 * 60 };
/** Failed logins for one email from one IP. Cleared by a successful login. */
export const LOGIN_FAIL: Rule = { name: "login-fail", limit: 8, windowSec: 15 * 60 };
/** New accounts from one IP. */
export const REGISTER_IP: Rule = { name: "register-ip", limit: 10, windowSec: 60 * 60 };

export type Verdict = { allowed: boolean; count: number; retryAfterSec: number };

const keyOf = (rule: Rule, parts: string[]) => createHash("sha256").update([rule.name, ...parts].join("\n")).digest("hex");
const windowStart = (rule: Rule, now = Date.now()) => new Date(Math.floor(now / (rule.windowSec * 1000)) * rule.windowSec * 1000);
const retryAfter = (rule: Rule, now = Date.now()) => Math.max(1, Math.ceil((windowStart(rule, now).getTime() + rule.windowSec * 1000 - now) / 1000));

let warned = false;
/** The table isn't there yet (schema not migrated): don't lock everyone out, but say so once. */
function missingTable(e: unknown): boolean {
  if ((e as { code?: string })?.code !== "42P01") return false;
  if (!warned) { warned = true; console.warn("[rate-limit] demo_rate_limits table missing: run npm run db:migrate. Limits are OFF until then."); }
  return true;
}

/** Counts one hit and says whether it's within the limit. */
export async function hit(pool: pg.Pool, rule: Rule, parts: string[]): Promise<Verdict> {
  try {
    const { rows } = await pool.query<{ count: number }>(
      `insert into demo_rate_limits (key, window_start, count) values ($1, $2, 1)
       on conflict (key) do update set
         count = case when demo_rate_limits.window_start = excluded.window_start then demo_rate_limits.count + 1 else 1 end,
         window_start = excluded.window_start
       returning count`,
      [keyOf(rule, parts), windowStart(rule)],
    );
    if (Math.random() < 0.02) void pool.query("delete from demo_rate_limits where window_start < now() - interval '1 day'").catch(() => {});
    const count = rows[0].count;
    return { allowed: count <= rule.limit, count, retryAfterSec: retryAfter(rule) };
  } catch (e) {
    if (missingTable(e)) return { allowed: true, count: 0, retryAfterSec: 0 };
    throw e;
  }
}

/** Current count without adding a hit. */
export async function peek(pool: pg.Pool, rule: Rule, parts: string[]): Promise<Verdict> {
  try {
    const { rows } = await pool.query<{ count: number }>("select count from demo_rate_limits where key = $1 and window_start = $2", [keyOf(rule, parts), windowStart(rule)]);
    const count = rows[0]?.count ?? 0;
    return { allowed: count < rule.limit, count, retryAfterSec: retryAfter(rule) };
  } catch (e) {
    if (missingTable(e)) return { allowed: true, count: 0, retryAfterSec: 0 };
    throw e;
  }
}

export async function clear(pool: pg.Pool, rule: Rule, parts: string[]): Promise<void> {
  try { await pool.query("delete from demo_rate_limits where key = $1", [keyOf(rule, parts)]); } catch (e) { if (!missingTable(e)) throw e; }
}

/** The caller's IP as Vercel reports it (x-real-ip / first x-forwarded-for); "local" when there's none (dev). */
export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** 429 with Retry-After and a message people can act on. */
export function tooMany(v: Verdict, what: string): Response {
  const minutes = Math.ceil(v.retryAfterSec / 60);
  return Response.json(
    { error: `Too many ${what}. Please wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.` },
    { status: 429, headers: { "Retry-After": String(v.retryAfterSec), "Cache-Control": "no-store" } },
  );
}
