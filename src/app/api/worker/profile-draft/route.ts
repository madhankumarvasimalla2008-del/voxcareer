// Builds a structured, unconfirmed worker profile draft from Phase 2 guided onboarding answers.
// Reuses existing auth (requireUserOrGuest) and AI extraction (extractProfile), with a zero-hallucination
// deterministic fallback when no LLM provider is configured or reachable. Never invents credentials.
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { extractProfile } from "@/lib/server/extract-profile";
import { requireUserOrGuest } from "@/lib/server/auth";
import {
  buildDeterministicWorkerProfile,
  buildWorkerTranscript,
  WorkerOnboardingSchema,
} from "@/features/worker-onboarding/model";

export const maxDuration = 95;

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUserOrGuest();
    const body = await req.json().catch(() => null);
    const parsed = WorkerOnboardingSchema.safeParse(body?.draft);
    if (!parsed.success) {
      throw new HttpError(400, "Some answers look invalid. Check your entries and try again.");
    }
    const draft = parsed.data;
    const source = user.id === "guest" ? "demo" : "live";
    const lines = buildWorkerTranscript(draft);
    if (!lines.length) {
      throw new HttpError(400, "Add at least one answer before building your profile.");
    }

    // Only attempt AI extraction when a server-side provider key is configured.
    const hasAi = !!process.env.GEMINI_API_KEY?.trim() || !!process.env.OPENROUTER_API_KEY?.trim();
    if (hasAi) {
      try {
        const extracted = await extractProfile(lines);
        // Keep everything unconfirmed until explicit worker confirmation; never fabricate certifications.
        return Response.json(
          { profile: { ...extracted, source }, mode: "ai" as const },
          { headers: { "Cache-Control": "no-store" } },
        );
      } catch {
        // Safe, honest fallback: never pretend AI succeeded and never leak provider errors.
      }
    }

    return Response.json(
      { profile: buildDeterministicWorkerProfile(draft, source), mode: "deterministic" as const },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e, "api/worker/profile-draft");
  }
}
