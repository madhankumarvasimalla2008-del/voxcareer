// ElevenLabs webhook tool (server-to-server). Authenticated by a shared secret header, not by origin.
// Spec: agent/ELEVENLABS-SETUP.md. Results come only from listVacancies().
import { errorResponse } from "@/lib/server/elevenlabs";
import { toolDetails } from "@/lib/server/job-tools";
import { listVacancies } from "@/lib/server/job-source";
import { assertToolAuth } from "@/lib/server/tool-auth";

export async function POST(req: Request) {
  try {
    assertToolAuth(req); // before reading the body
    const text = await req.text();
    let raw: unknown = null; // empty body = no parameters
    if (text.trim()) {
      try { raw = JSON.parse(text); } catch { return Response.json({ error: "Body must be JSON." }, { status: 400 }); }
    }
    const { status, body } = toolDetails(raw, await listVacancies());
    return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "tools/job-details");
  }
}
