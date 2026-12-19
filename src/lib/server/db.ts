// Server-only Postgres pool (Neon in production, Docker Postgres locally). Connection strings never leave the server.
import pg from "pg";
import { HttpError } from "./elevenlabs";

const g = globalThis as unknown as { voxPool?: pg.Pool };

export const NOT_CONFIGURED = "Demo accounts aren't set up on this server yet (STORAGE_DATABASE_URL or DATABASE_URL is missing).";

/** Resolves the pooled Postgres connection string (Neon on Vercel first, local DATABASE_URL fallback). */
export function databaseUrl(): string | undefined {
  return process.env.STORAGE_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim() || undefined;
}

/** One pool per server instance (reused across hot reloads and Fluid Compute requests). */
export function db(): pg.Pool {
  const url = databaseUrl();
  if (!url) throw new HttpError(503, NOT_CONFIGURED);
  g.voxPool ??= new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  return g.voxPool;
}
