// Server-only ElevenLabs helpers. ELEVENLABS_API_KEY never leaves this module.
import { unstable_rethrow } from "next/navigation";
import type { TranscriptLine } from "@/lib/voice/types";

const API = "https://api.elevenlabs.io/v1/convai";

/** An error whose message is safe to show the user (no secrets, no transcript content). */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function errorResponse(e: unknown, route: string) {
  unstable_rethrow(e); // Next's own control flow (e.g. cookies() during prerendering) isn't an error to answer
  if (e instanceof HttpError) {
    // HttpError messages are user-facing by design (no secrets, no transcript), so they're safe to log.
    if (e.status >= 500) console.warn(`[${route}] ${e.status}: ${e.message}`);
    return Response.json({ error: e.message }, { status: e.status });
  }
  const rawCode = (e as { code?: unknown } | null)?.code;
  const code = typeof rawCode === "string" && /^[\w-]+$/.test(rawCode) ? rawCode : undefined;
  if (code === "42P01") {
    console.warn(`[${route}] 503: missing database table (42P01) — run npm run db:migrate`);
    return Response.json(
      { error: "Demo accounts aren't set up on this server yet (database schema not migrated)." },
      { status: 503 },
    );
  }
  // Log the error type and safe code only: messages from upstream libraries can echo request content or SQL.
  console.error(`[${route}] unexpected error:`, e instanceof Error ? e.name : typeof e, ...(code ? [`code=${code}`] : []));
  return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}

type Config = { apiKey: string; agentId: string };

/** null = not configured (demo mode). Half-configured is an error, not a silent demo. */
export function elevenLabsConfig(): Config | null {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const agentId = process.env.ELEVENLABS_AGENT_ID?.trim();
  if (!apiKey && !agentId) return null;
  if (!apiKey || !agentId) throw new HttpError(500, "ElevenLabs is half-configured: set both ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID.");
  return { apiKey, agentId };
}

/**
 * ponytail: VOXCAREER has no user accounts yet, so "authenticated" means a same-origin browser request
 * (blocks cross-site use of our key). Replace with a real session check when accounts land.
 */
export function assertSameOrigin(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if ((site && site !== "same-origin") || (origin && host && new URL(origin).host !== host)) {
    throw new HttpError(403, "Forbidden");
  }
}

async function get(path: string, { apiKey }: Config, notFound: string) {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { headers: { "xi-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new HttpError(502, "Couldn't reach ElevenLabs. Check your connection and try again.");
  }
  if (res.ok) return res.json();
  if (res.status === 401 || res.status === 403) throw new HttpError(502, "ElevenLabs rejected the server's API key (ELEVENLABS_API_KEY).");
  if (res.status === 404 || res.status === 422) throw new HttpError(404, notFound);
  if (res.status === 429) throw new HttpError(503, "ElevenLabs is rate-limiting requests. Wait a moment and try again.");
  throw new HttpError(502, `ElevenLabs returned an error (${res.status}).`);
}

/** Short-lived WebRTC conversation token for the configured private agent. */
export async function getConversationToken(cfg: Config): Promise<string> {
  const data = await get(`/conversation/token?agent_id=${encodeURIComponent(cfg.agentId)}`, cfg, "ElevenLabs agent not found. Check ELEVENLABS_AGENT_ID.");
  if (typeof data?.token !== "string") throw new HttpError(502, "ElevenLabs didn't return a conversation token.");
  return data.token;
}

type RawTurn = { role?: string; message?: string | null; time_in_call_secs?: number };

/**
 * The stored transcript of one conversation. `processing` means ElevenLabs hasn't finished
 * writing it yet: the caller should retry shortly.
 */
export async function getTranscript(cfg: Config, conversationId: unknown): Promise<{ status: "done" | "processing"; lines: TranscriptLine[] }> {
  if (typeof conversationId !== "string" || !/^[\w-]{1,128}$/.test(conversationId)) throw new HttpError(400, "Invalid conversation ID.");
  const data = await get(`/conversations/${conversationId}`, cfg, "Conversation not found on ElevenLabs.");
  // Only our own agent's conversations: the key may have access to others.
  if (data?.agent_id !== cfg.agentId) throw new HttpError(404, "Conversation not found on ElevenLabs.");
  if (data.status === "failed") throw new HttpError(502, "ElevenLabs reports this conversation failed, so there's no transcript to read. Please run the interview again.");
  if (data.status !== "done") return { status: "processing", lines: [] };

  const turns: RawTurn[] = Array.isArray(data.transcript) ? data.transcript : [];
  const lines = turns
    .filter((t) => typeof t.message === "string" && t.message.trim())
    .map((t, i) => ({
      id: `${conversationId}-${i}`,
      speaker: t.role === "agent" ? ("agent" as const) : ("user" as const),
      text: t.message!.trim(),
      at: Math.round((t.time_in_call_secs ?? 0) * 1000),
    }));
  return { status: "done", lines };
}

