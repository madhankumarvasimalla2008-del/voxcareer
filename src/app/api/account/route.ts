// The signed-in user's career workspace. GET loads it; PUT saves it if it's still at the version the client
// loaded (409 otherwise, so a stale tab or second device never silently overwrites newer data); DELETE
// deletes the demo account and everything in it. The user always comes from the session, never the request.
import { z } from "zod";
import { deleteUser, getRow, MAX_ROW_BYTES, RowInput, saveRow } from "@/lib/server/accounts";
import { endSession, requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ row: await getRow(db(), user.id) }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/account");
  }
}

const Save = z.object({ version: z.number().int().positive(), row: RowInput }).strict();

export async function PUT(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const text = await req.text();
    if (text.length > MAX_ROW_BYTES) throw new HttpError(413, "Your profile is too large to save. Remove some content and try again.");
    const body = Save.safeParse((() => { try { return JSON.parse(text); } catch { return null; } })());
    if (!body.success) throw new HttpError(400, "Invalid save request.");
    const version = await saveRow(db(), user.id, body.data.row, body.data.version);
    if (version === null) return Response.json({ error: "Changed on another device." }, { status: 409, headers: noStore });
    return Response.json({ version }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/account");
  }
}

export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = z.object({ confirm: z.literal("DELETE") }).strict().safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, "Type DELETE to confirm. Nothing was deleted.");
    await deleteUser(db(), user.id); // sessions, profile and interview history cascade
    await endSession();
    return Response.json({ deleted: true }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/account");
  }
}
