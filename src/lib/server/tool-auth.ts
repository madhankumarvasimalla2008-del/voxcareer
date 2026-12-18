// Authentication for ElevenLabs webhook tools (server-to-server). ElevenLabs sends a shared secret in a
// request header; we compare it in constant time. Fails closed when the secret is missing, short, or reused.
import { createHash, timingSafeEqual } from "node:crypto";
import { HttpError } from "./elevenlabs";

export const TOOL_SECRET_HEADER = "x-voxcareer-tool-secret";
const MIN_LENGTH = 32;

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest(); // equal-length buffers for timingSafeEqual

/** Throws 503 if the endpoint isn't safely configured, 401 if the header is missing or wrong. Never logs the secret. */
export function assertToolAuth(req: Request, env: Record<string, string | undefined> = process.env) {
  const secret = env.ELEVENLABS_TOOL_SECRET?.trim();
  if (!secret || secret.length < MIN_LENGTH || secret === env.ELEVENLABS_API_KEY?.trim()) {
    throw new HttpError(503, "This tool endpoint is not configured.");
  }
  const got = req.headers.get(TOOL_SECRET_HEADER) ?? "";
  if (!timingSafeEqual(digest(got), digest(secret))) throw new HttpError(401, "Unauthorized");
}
