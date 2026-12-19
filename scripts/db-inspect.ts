// Run: npm run db:inspect -- [--env <file>]   (default .env.local)
// READ-ONLY: shows which database STORAGE_DATABASE_URL / DATABASE_URL points at (host, Neon endpoint and project, database)
// and whether db/schema.sql is applied there. Never prints the connection string, user or password; changes nothing.
import pg from "pg";
import { connectionInfo, envFileArg, hostLabel, identify, loadEnv, schemaStatus } from "./db-target";

const file = envFileArg();
if (!loadEnv(file)) console.log(`(no env file ${file}; using the environment only)`);
const conn = connectionInfo();
if (!conn) { console.error("Neither STORAGE_DATABASE_URL nor DATABASE_URL is set."); process.exit(1); }

const client = new pg.Client({ connectionString: conn.url.toString() });
try {
  await client.connect();
  await client.query("set default_transaction_read_only = on"); // belt and braces: this session can't write
  const t = await identify(client, conn.variable, conn.url);
  console.log("Target (no secrets):");
  console.log(`  variable        ${t.variable}`);
  console.log(`  host            ${hostLabel(t)}${t.neon ? (t.pooled ? ", pooled" : ", direct") : ""}`);
  console.log(`  neon endpoint   ${t.endpointId ?? "-"}`);
  console.log(`  neon project    ${t.neonProjectId ?? "not exposed by the server: match the endpoint in the Neon console"}`);
  console.log(`  database        ${t.database}  (Postgres ${t.serverVersion})`);
  const s = await schemaStatus(client);
  console.log(`Schema (db/schema.sql): ${s.applied ? "APPLIED" : s.partial ? "PARTIALLY APPLIED" : "NOT APPLIED"}`);
  for (const [k, v] of [["missing tables", s.missingTables], ["missing columns", s.missingColumns], ["missing indexes", s.missingIndexes]] as const) if (v.length) console.log(`  ${k}: ${v.join(", ")}`);
  if (Object.keys(s.rows).length) console.log(`  rows: ${Object.entries(s.rows).map(([k, n]) => `${k}=${n}`).join(", ")}`);
} catch (e) {
  // pg messages don't include the password, but strip anything URL-like anyway.
  console.error(`Inspection failed: ${(e instanceof Error ? e.message : String(e)).replace(/postgres(ql)?:\/\/\S+/gi, "<url>")}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
