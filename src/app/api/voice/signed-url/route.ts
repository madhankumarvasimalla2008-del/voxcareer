// TEMPORARY diagnostic (WebSocket path). Delete with src/app/diag/voice-ws once the WebRTC issue is resolved.
// Returns only a short-lived signed URL; the API key stays on the server. Disabled in production builds.
import { assertSameOrigin, elevenLabsConfig, errorResponse, getSignedUrl, HttpError } from "@/lib/server/elevenlabs";

export async function POST(req: Request) {
  try {
    if (process.env.NODE_ENV === "production") throw new HttpError(404, "Not found");
    assertSameOrigin(req);
    const cfg = elevenLabsConfig();
    if (!cfg) throw new HttpError(503, "ElevenLabs isn't configured on the server.");
    return Response.json({ signedUrl: await getSignedUrl(cfg) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/voice/signed-url");
  }
}
