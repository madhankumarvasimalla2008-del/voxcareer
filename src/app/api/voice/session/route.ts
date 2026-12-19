// Starts a live interview: exchanges the server-side ElevenLabs API key for a short-lived
// WebRTC conversation token. Only the token reaches the browser.
import { assertSameOrigin, elevenLabsConfig, errorResponse, getConversationToken } from "@/lib/server/elevenlabs";
import { requireUser } from "@/lib/server/auth";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await requireUser(); // signed-in users only (401 otherwise)
    const cfg = elevenLabsConfig();
    if (!cfg) return Response.json({ mode: "demo" }); // no credentials: client offers the labelled demo
    const conversationToken = await getConversationToken(cfg);
    return Response.json({ mode: "live", conversationToken }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/voice/session");
  }
}
