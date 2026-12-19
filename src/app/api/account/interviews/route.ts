// Interview history of the signed-in user: list (GET) and add (POST, once per conversation).
// Limits: request size (413), lines per interview and interviews per account (400).
import { z } from "zod";
import { addInterview, interviewCount, listInterviews, MAX_INTERVIEW_BYTES, MAX_INTERVIEW_LINES, MAX_INTERVIEWS_PER_USER } from "@/lib/server/accounts";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ interviews: await listInterviews(db(), user.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/account/interviews");
  }
}

const Add = z.object({
  conversationId: z.string().min(1).max(200).nullable(),
  kind: z.enum(["interview", "migrated"]),
  transcript: z.array(z.unknown()).min(1, "The interview has no lines to save.")
    .max(MAX_INTERVIEW_LINES, `An interview can have at most ${MAX_INTERVIEW_LINES.toLocaleString("en")} lines.`),
}).strict();

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    // Size first, from the header when present, then from the bytes actually received.
    if (Number(req.headers.get("content-length") ?? 0) > MAX_INTERVIEW_BYTES) throw tooLarge();
    const text = await req.text();
    if (Buffer.byteLength(text) > MAX_INTERVIEW_BYTES) throw tooLarge();
    const body = Add.safeParse((() => { try { return JSON.parse(text); } catch { return null; } })());
    if (!body.success) throw new HttpError(400, body.error.issues.find((i) => i.path[0] === "transcript")?.message ?? "Invalid interview.");
    if ((await interviewCount(db(), user.id)) >= MAX_INTERVIEWS_PER_USER) {
      throw new HttpError(400, `Interview history is full (${MAX_INTERVIEWS_PER_USER} saved interviews). Use Reset demo data in Settings to start over.`);
    }
    await addInterview(db(), user.id, body.data.conversationId, body.data.kind, body.data.transcript);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/account/interviews");
  }
}

const tooLarge = () => new HttpError(413, `This interview is too large to save (limit ${MAX_INTERVIEW_BYTES / 1024} KB). It's still on your profile.`);
