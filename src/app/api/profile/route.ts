// Live interview → profile. Takes only an ElevenLabs conversation ID, fetches the real transcript
// server-side, and extracts an evidence-backed profile where every item starts unconfirmed.
// Stateless: the profile is persisted by the client, which applies a result only once per conversation.
import { createHash } from "node:crypto";
import { assertSameOrigin, elevenLabsConfig, errorResponse, getTranscript, HttpError } from "@/lib/server/elevenlabs";
import { extractProfile, extractProfileUpdate } from "@/lib/server/extract-profile";
import { isFocus, type ExistingRef } from "@/features/profile-update/fields";
import { requireUserOrGuest } from "@/lib/server/auth";

export const maxDuration = 120; // ElevenLabs ≤15s + LLM budget ≤95s, Gemini and OpenRouter fallback included (see RETRY in extract-profile)

type Result = { status: number; body: object };

/**
 * Identical requests already running on this instance share one extraction (double-clicks, client
 * retries after a dropped connection), so a duplicate never costs a second LLM call.
 * ponytail: per-instance only; a shared store (KV/DB) would dedupe across instances.
 */
const inflight = new Map<string, Promise<Result>>();

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUserOrGuest(); // signed-in users or the guest demo (401 otherwise)
    const cfg = elevenLabsConfig();
    if (!cfg) throw new HttpError(503, "ElevenLabs isn't configured on the server, so there's no live transcript to read.");
    const body = await req.json().catch(() => null);

    const key = createHash("sha256").update(JSON.stringify([user.id, body?.conversationId, body?.mode, body?.focus, body?.existing])).digest("hex");
    let job = inflight.get(key);
    if (!job) {
      job = run(cfg, body).finally(() => inflight.delete(key));
      inflight.set(key, job);
    }
    const { status, body: out } = await job;
    return Response.json(out, { status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/profile");
  }
}

async function run(cfg: NonNullable<ReturnType<typeof elevenLabsConfig>>, body: Record<string, unknown> | null): Promise<Result> {
  const { status, lines } = await getTranscript(cfg, body?.conversationId);
  // ElevenLabs finishes writing transcripts a few seconds after the call ends: client retries on 202.
  if (status === "processing") return { status: 202, body: { status } };
  if (!lines.some((l) => l.speaker === "user")) {
    throw new HttpError(422, "The transcript has no answers from you, so there's nothing to build a profile from. Try the interview again.");
  }

  try {
    // Update mode ("Tell Vox"): extract only new facts/corrections. The client merges after the user confirms.
    if (body?.mode === "update") {
      const existing = parseExisting(body.existing);
      const focus = isFocus(body.focus) ? body.focus : "skill";
      const update = await extractProfileUpdate(lines, focus, existing);
      return { status: 200, body: { status, update, transcript: lines } };
    }

    const profile = await extractProfile(lines);
    return { status: 200, body: { status, profile, transcript: lines } };
  } catch (e) {
    // Every LLM provider failed: the error goes back with the transcript, so the client keeps the user's words.
    const res = errorResponse(e, "api/profile");
    return { status: res.status, body: { ...(await res.json()), transcript: lines } };
  }
}

const SECTIONS = new Set(["personal", "skills", "experience", "education", "projects", "achievements", "certifications", "interests"]);
/** Labels of the user's existing items (client-supplied): validated and capped before going into a prompt. */
function parseExisting(v: unknown): ExistingRef[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 300).flatMap((e) =>
    e && typeof e.id === "string" && typeof e.label === "string" && SECTIONS.has(e.section)
      ? [{ id: e.id.slice(0, 80), section: e.section, label: e.label.replace(/[\r\n|]+/g, " ").slice(0, 200) }]
      : []);
}
