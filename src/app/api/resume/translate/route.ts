// Resume language switcher: translates resume text fields. Stateless; the client caches results separately
// from the profile, so a translation never overwrites the original.
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { TranslateRequest, translateItems } from "@/lib/server/translate-resume";
import { requireUserOrGuest } from "@/lib/server/auth";

export const maxDuration = 120; // LLM budget ≤95s, Gemini and OpenRouter fallback included

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await requireUserOrGuest(); // signed-in users or the guest demo (401 otherwise)
    const body = TranslateRequest.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, "Invalid translation request.");
    const out = await translateItems(body.data.language, body.data.items, body.data.keep);
    return Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    // Provider errors are worded for profile extraction; give the resume page its own wording (status kept).
    if (e instanceof HttpError && e.status >= 500) {
      console.warn(`[api/resume/translate] ${e.status}: ${e.message}`);
      const error = e.status === 502 && /translation/i.test(e.message) ? e.message
        : e.status === 504 ? "The translation took too long. Your original resume is unchanged: please retry."
          : "Translation isn't available right now. Your original resume is unchanged: please retry in a minute.";
      return Response.json({ error }, { status: e.status });
    }
    return errorResponse(e, "api/resume/translate");
  }
}
