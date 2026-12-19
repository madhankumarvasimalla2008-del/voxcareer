// Identifies which Postgres database a connection string points at, and whether db/schema.sql is applied there,
// WITHOUT printing the connection string, user or password. Shared by db-inspect.ts (read-only) and db-migrate.ts.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import pg from "pg";

/** Loads KEY=value pairs from an env file into process.env (BOM-safe; existing variables win). Values are never printed. */
export function loadEnv(file: string): boolean {
  try {
    const vars = parseEnv(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    for (const [k, v] of Object.entries(vars)) process.env[k] ??= v;
    return true;
  } catch {
    return false;
  }
}

/** `--env <file>` from the command line, else .env.local. */
export const envFileArg = () => { const i = process.argv.indexOf("--env"); return i > 0 ? process.argv[i + 1] : ".env.local"; };

/** Host without identifying detail: Neon hosts become "Neon <region>", local stays as is, anything else is masked. */
export function hostLabel(t: Pick<Target, "host" | "neon">): string {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(t.host)) return t.host;
  if (t.neon) return `Neon ${t.host.match(/\.([a-z]+-[a-z]+-\d+)\.aws\.neon\.tech$/i)?.[1] ?? "(region unknown)"}`;
  return "(remote host hidden)";
}

export type Target = {
  variable: "STORAGE_DATABASE_URL" | "DATABASE_URL";
  host: string;            // hostname only (not secret); no user, password or query string
  neon: boolean;
  pooled: boolean;
  endpointId: string | null; // Neon compute endpoint, e.g. ep-cool-name-a1b2c3d4: shown in the Neon console under the project's branch
  database: string;
  neonProjectId: string | null; // from the server's own neon.* settings, when it exposes them
  serverVersion: string;
};

export function connectionInfo(): { variable: Target["variable"]; url: URL } | null {
  for (const variable of ["STORAGE_DATABASE_URL", "DATABASE_URL"] as const) {
    const raw = process.env[variable]?.trim();
    if (raw) return { variable, url: new URL(raw) };
  }
  return null;
}

// Settings whose names suggest secrets are never read.
const SECRETISH = /pass|secret|key|token|auth|cred/i;

export async function identify(client: pg.Client, variable: Target["variable"], url: URL): Promise<Target> {
  const host = url.hostname;
  const neon = /\.neon\.tech$/i.test(host);
  const { rows: [meta] } = await client.query<{ db: string; version: string }>("select current_database() as db, current_setting('server_version') as version");
  const { rows: settings } = await client.query<{ name: string; setting: string }>("select name, setting from pg_settings where name like 'neon.%'");
  const safe = Object.fromEntries(settings.filter((s) => !SECRETISH.test(s.name)).map((s) => [s.name, s.setting]));
  return {
    variable, host, neon,
    pooled: /-pooler\./i.test(host),
    endpointId: host.match(/^(ep-[a-z0-9-]+?)(?:-pooler)?\./i)?.[1] ?? null,
    database: meta.db,
    neonProjectId: safe["neon.project_id"] || null,
    serverVersion: meta.version,
  };
}

/** Expected tables → columns, and index names, parsed from db/schema.sql. */
export function expectedSchema() {
  const sql = readFileSync("db/schema.sql", "utf8");
  const tables: Record<string, string[]> = {};
  for (const m of sql.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\n\);/g)) {
    tables[m[1]] = [...m[2].matchAll(/^\s+([a-z_]+)\s+(?:uuid|text|jsonb|integer|timestamptz)\b/gm)].map((c) => c[1]);
  }
  const indexes = [...sql.matchAll(/create (?:unique )?index if not exists (\w+)/g)].map((m) => m[1]);
  return { tables, indexes };
}

export type SchemaStatus = { applied: boolean; partial: boolean; missingTables: string[]; missingColumns: string[]; missingIndexes: string[]; rows: Record<string, number> };

/** Read-only comparison of the database against db/schema.sql. */
export async function schemaStatus(client: pg.Client): Promise<SchemaStatus> {
  const want = expectedSchema();
  const { rows: cols } = await client.query<{ t: string; c: string }>(
    "select table_name as t, column_name as c from information_schema.columns where table_schema = 'public' and table_name = any($1)", [Object.keys(want.tables)]);
  const { rows: idx } = await client.query<{ n: string }>("select indexname as n from pg_indexes where schemaname = 'public' and indexname = any($1)", [want.indexes]);
  const have = new Set(cols.map((r) => `${r.t}.${r.c}`)), haveTables = new Set(cols.map((r) => r.t)), haveIdx = new Set(idx.map((r) => r.n));
  const missingTables = Object.keys(want.tables).filter((t) => !haveTables.has(t));
  const missingColumns = Object.entries(want.tables).filter(([t]) => haveTables.has(t)).flatMap(([t, cs]) => cs.filter((c) => !have.has(`${t}.${c}`)).map((c) => `${t}.${c}`));
  const missingIndexes = want.indexes.filter((n) => !haveIdx.has(n));
  const rows: Record<string, number> = {};
  for (const t of Object.keys(want.tables).filter((t) => haveTables.has(t))) {
    rows[t] = Number((await client.query(`select count(*)::int as n from ${t}`)).rows[0].n); // t comes from schema.sql, not input
  }
  const applied = !missingTables.length && !missingColumns.length && !missingIndexes.length;
  return { applied, partial: !applied && haveTables.size > 0, missingTables, missingColumns, missingIndexes, rows };
}
