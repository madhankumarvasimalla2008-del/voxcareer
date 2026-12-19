// Run: npm run db:migrate -- [--env <file>]   (default .env.local)
// Applies db/schema.sql (idempotent, one transaction) to STORAGE_DATABASE_URL or DATABASE_URL. Never prints the URL.
// Target guard: a local database (localhost/127.0.0.1) needs nothing extra. A Neon database is only migrated when it
// matches EXPECTED_NEON_PROJECT (if the server exposes its project id) or EXPECTED_NEON_ENDPOINT; any other host needs
// EXPECTED_DB_HOST. Check the target first with `npm run db:inspect -- --env <file>`.
import { readFileSync } from "node:fs";
import pg from "pg";
import { connectionInfo, envFileArg, hostLabel, identify, loadEnv, schemaStatus, type Target } from "./db-target";

loadEnv(envFileArg());
const conn = connectionInfo();
if (!conn) {
  console.error("STORAGE_DATABASE_URL or DATABASE_URL is not set (env file or the environment).");
  process.exit(1);
}

/** null = confirmed; otherwise why the target isn't confirmed. */
function unconfirmed(t: Target): string | null {
  const same = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase(); // hostnames are case-insensitive
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(t.host)) return null;
  const project = process.env.EXPECTED_NEON_PROJECT?.trim(), endpoint = process.env.EXPECTED_NEON_ENDPOINT?.trim();
  if (t.neon) {
    if (!project && !endpoint) return "Neon target: set EXPECTED_NEON_PROJECT and/or EXPECTED_NEON_ENDPOINT to the database you mean to migrate.";
    if (project && t.neonProjectId && t.neonProjectId !== project) return `connected Neon project ${t.neonProjectId} is not EXPECTED_NEON_PROJECT ${project}.`;
    if (endpoint && !same(t.endpointId, endpoint)) return `connected Neon endpoint ${t.endpointId} is not EXPECTED_NEON_ENDPOINT ${endpoint}.`;
    if (project && !t.neonProjectId && !endpoint) return "this Neon server doesn't expose its project id: confirm the endpoint in the Neon console and set EXPECTED_NEON_ENDPOINT.";
    return null;
  }
  const host = process.env.EXPECTED_DB_HOST?.trim();
  return same(host, t.host) ? null : "non-local host: set EXPECTED_DB_HOST to its hostname to confirm.";
}

const client = new pg.Client({ connectionString: conn.url.toString() });
try {
  await client.connect();
  const target = await identify(client, conn.variable, conn.url);
  console.log(`Target: ${target.variable} → ${hostLabel(target)} · endpoint ${target.endpointId ?? "-"} · project ${target.neonProjectId ?? "not exposed"} · database ${target.database}`);
  const why = unconfirmed(target);
  if (why) {
    console.error(`Not migrating: ${why}`);
    process.exitCode = 2;
  } else {
    await client.query("begin");
    await client.query(readFileSync("db/schema.sql", "utf8"));
    await client.query("commit");
    const s = await schemaStatus(client);
    console.log(`Schema applied: ${s.applied ? "verified complete" : "INCOMPLETE"} · rows ${Object.entries(s.rows).map(([k, n]) => `${k}=${n}`).join(", ")}`);
    if (!s.applied) process.exitCode = 1;
  }
} catch (e) {
  await client.query("rollback").catch(() => {});
  console.error(`Migration failed, nothing changed: ${(e instanceof Error ? e.message : String(e)).replace(/postgres(ql)?:\/\/\S+/gi, "<url>")}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
