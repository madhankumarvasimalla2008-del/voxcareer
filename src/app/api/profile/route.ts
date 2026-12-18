// Live interview → profile. Takes only an ElevenLabs conversation ID, fetches the real transcript
// server-side, and extracts an evidence-backed profile where every item starts unconfirmed.
import { assertSameOrigin, elevenLabsConfig, errorResponse, getTranscript, HttpError } from "@/lib/server/elevenlabs";
import { extractProfile, extractProfileUpdate } from "@/lib/server/extract-profile";
import { isFocus, type ExistingRef } from "@/features/profile-update/fields";

export const maxDuration = 120; // LLM extraction can take a while on long interviews

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const cfg = elevenLabsConfig();
    if (!cfg) throw new HttpError(503, "ElevenLabs isn't configured on the server, so there's no live transcript to read.");
    const body = await req.json().catch(() => null);

    const { status, lines } = await getTranscript(cfg, body?.conversationId);
    // ElevenLabs finishes writing transcripts a few seconds after the call ends: client retries on 202.
    if (status === "processing") return Response.json({ status }, { status: 202 });
    if (!lines.some((l) => l.speaker === "user")) {
      throw new HttpError(422, "The transcript has no answers from you, so there's nothing to build a profile from. Try the interview again.");
    }

    // Update mode ("Tell Vox"): extract only new facts/corrections. The client merges after the user confirms.
    if (body?.mode === "update") {
      const existing = parseExisting(body.existing);
      const focus = isFocus(body.focus) ? body.focus : "skill";
      const update = await extractProfileUpdate(lines, focus, existing);
      return Response.json({ status, update, transcript: lines }, { headers: { "Cache-Control": "no-store" } });
    }

    const profile = await extractProfile(lines);
    return Response.json({ status, profile, transcript: lines }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/profile");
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
