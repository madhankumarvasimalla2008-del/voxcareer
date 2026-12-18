"use client";

// TEMPORARY: same published agent over WebSocket (signedUrl), to isolate WebRTC. Results go to window.__wsdiag
// for the test driver; the signed URL is never stored, logged or rendered.
import { useRef, useState } from "react";
import { ConversationProvider, useConversation, useConversationControls } from "@elevenlabs/react";

type Diag = {
  started: number; statuses: { t: number; status: string }[]; errors: { t: number; message: string; context?: unknown }[];
  disconnect: unknown; conversationId: string | null; messages: { t: number; role: string; chars: number }[]; done: boolean;
};
const LIMIT_MS = 60_000;

export function WsDiag() {
  return <ConversationProvider><Inner /></ConversationProvider>;
}

function Inner() {
  const d = useRef<Diag | null>(null);
  const [, render] = useState(0);
  const t = () => Date.now() - (d.current?.started ?? Date.now());
  const push = (fn: (x: Diag) => void) => { if (d.current) { fn(d.current); (window as unknown as { __wsdiag: Diag }).__wsdiag = d.current; render((n) => n + 1); } };

  const { startSession } = useConversation({
    onStatusChange: ({ status }) => push((x) => x.statuses.push({ t: t(), status })),
    onConnect: ({ conversationId }) => push((x) => { x.conversationId = conversationId; }),
    onError: (message, context) => push((x) => x.errors.push({ t: t(), message, context: safeJson(context) })),
    onMessage: ({ role, message }) => push((x) => x.messages.push({ t: t(), role, chars: message.length })),
    onDisconnect: (details) => push((x) => { x.disconnect = safeJson(details); x.done = true; }),
  });
  const controls = useConversationControls();

  const start = async () => {
    d.current = { started: Date.now(), statuses: [], errors: [], disconnect: null, conversationId: null, messages: [], done: false };
    push(() => {});
    try {
      const res = await fetch("/api/voice/signed-url", { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
      startSession({ signedUrl: body.signedUrl, connectionType: "websocket" }); // never combined with conversationToken
      setTimeout(() => { try { controls.endSession(); } catch { /* already ended */ } }, LIMIT_MS);
    } catch (e) {
      push((x) => { x.errors.push({ t: t(), message: e instanceof Error ? e.message : String(e) }); x.done = true; });
    }
  };

  const x = d.current;
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-8 text-sm">
      <h1 className="text-xl font-medium">Temporary WebSocket voice diagnostic</h1>
      <button onClick={start} className="rounded-full border border-border px-4 py-2">Start WebSocket test (60s)</button>
      {x && (
        <pre className="whitespace-pre-wrap rounded-xl border border-border bg-card p-4 text-xs">
          {JSON.stringify({ conversationId: x.conversationId, statuses: x.statuses, errors: x.errors, disconnect: x.disconnect, messages: x.messages.length, done: x.done }, null, 2)}
        </pre>
      )}
    </main>
  );
}

function safeJson(v: unknown) {
  try { return JSON.parse(JSON.stringify(v ?? null)); } catch { return String(v); }
}
