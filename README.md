# VOXCAREER

**Your Voice. Your Talent. Your Opportunity.**: a voice-first, multilingual career platform built with ElevenLabs.

Next.js 16 · TypeScript · Tailwind 4 · shadcn/ui (Base UI) · Framer Motion · Lucide

## Run

```bash
npm install
npm run dev   # http://localhost:3000
```

Without credentials, the app runs a **demo interviewer**, clearly labelled as demo mode. It is scripted, may simulate answers, and produces a labelled **sample profile** that is not built from what you said.

## Live mode: setup

Copy `.env.example` to `.env.local` and set:

| Variable | Required for | Notes |
|---|---|---|
| `ELEVENLABS_API_KEY` | live interviews | Server-only. Needs Conversational AI access (read conversations + create conversation tokens). |
| `ELEVENLABS_AGENT_ID` | live interviews | The agent Vox runs on. Set both ElevenLabs vars or neither: half-configured is an error, not a silent demo. |
| `GEMINI_API_KEY` | profile extraction | Server-only ([get one](https://aistudio.google.com/apikey)). Without it, live interviews still work, but profile extraction returns a clear error and keeps the conversation ID so you can retry. |
| `LLM_PROVIDER` | optional | Unset or exactly `gemini` (model `gemini-3.8-flash`, via `@google/genai`). Gemini is always the primary provider. |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | optional fallback | Set both or neither. Used only when Gemini is overloaded, rate-limited, down or times out (after its own retries), never for a bad key or malformed request. The model must support structured outputs. OpenRouter forwards prompts to that model's provider: synthetic data only, like the free Gemini tier. |

> [!WARNING]
> **Free-tier Gemini is for synthetic/demo candidate data only.** Prompts sent through the unpaid Gemini API may be used by Google to improve its products. Do not run real candidates' interviews (names, employers, education, any personal information) through this configuration. Use a paid Gemini tier, with terms that cover personal data, before real users.

Restart `npm run dev` after editing `.env.local`.

**Agent setup (ElevenLabs dashboard):**

1. Paste [`agent/vox-system-prompt.md`](agent/vox-system-prompt.md) into the agent's system prompt.
2. Make the agent **private** (authentication enabled). The app uses WebRTC conversation tokens.
3. For languages other than English, enable the **language** override in the agent's Security settings. English needs no override.
4. Optionally reference `{{user_name}}` and `{{career_goal}}` in the prompt: the app sends them as dynamic variables.

### How a live interview flows

1. `POST /api/voice/session` asks ElevenLabs for a conversation token (`GET /v1/convai/conversation/token?agent_id=…`) using the server key and returns **only the token**.
2. The browser requests the microphone, then starts a WebRTC session through `@elevenlabs/react` (`ConversationProvider`, `useConversation`, `useConversationControls`, `useConversationStatus`, `useConversationMode`, `useConversationInput`). The SDK's real status, mode, mute state and messages drive the waveform, indicators and transcript.
3. When you end the interview, or Vox ends it, the app captures the ElevenLabs **conversation ID** and sends it to `POST /api/profile`.
4. The server fetches the stored transcript (`GET /v1/convai/conversations/{id}`), checks it belongs to the configured agent, and returns `202` while ElevenLabs is still processing. The client retries for about a minute.
5. The LLM extracts a validated profile (zod schema sent to Gemini as `responseJsonSchema`, then re-validated with zod on the server). Every item carries `value`, `source_quote`, `evidence_status` (`explicitly_stated` / `inferred` / `unconfirmed`) and `confidence`. The server then checks that each quote really appears in **your** words; if it doesn't, the item is downgraded to `unconfirmed`. Nothing is invented: missing details stay empty.
6. Everything starts **unconfirmed** on `/profile`, with its supporting quote. Only confirmed items (and confirmed name/headline/summary) appear on the resume unless you opt in.

If extraction fails (no LLM key, rate limit, network), the conversation ID is saved and `/interview` offers **Retry building my profile**.

### Security notes

- API keys stay on the server. Routes return only a token or a profile.
- VOXCAREER has no user accounts yet, so the API routes accept **same-origin browser requests only** (`src/lib/server/elevenlabs.ts`, `assertSameOrigin`). Add a real session check there when accounts exist. Conversation IDs are unguessable and limited to your agent.
- Logs record the LLM provider, attempt number and HTTP status only, never transcripts, quotes or keys.

### LLM providers and failures

`src/lib/server/extract-profile.ts`: Gemini retries 429/5xx with jittered backoff, then (if configured) OpenRouter takes over within the same 95s budget. Both outputs go through the same schema validation and evidence check. If every provider fails, the API returns a sanitized error together with the transcript, and the client keeps it (`pendingTranscript`) plus the conversation ID for a retry. An empty extraction is rejected (422) instead of replacing a saved profile.

### Resume language switcher

The resume builder shows the resume in English, తెలుగు, हिन्दी or the original language (`src/features/resume-i18n/`). Text is translated by `POST /api/resume/translate` through the same providers as extraction (Gemini, then the optional OpenRouter fallback); email and phone are never sent. Each translated item must keep every number of its source and add none, or it stays in the original language with a notice. Translations are cached per source text in `resumeTranslations`, separate from the profile, so switching languages or re-rendering never re-translates and the original profile and transcript are never changed. Download PDF prints the selected language and refuses while a translation is missing or failed. Same synthetic-data-only rule as extraction.

### Checks

```bash
npm run lint
npx tsc --noEmit
npm run check:extraction   # offline: evidence guard + mapping, no keys needed
npm run check:profile-route # offline: /api/profile with mocked ElevenLabs, Gemini and OpenRouter (retries, fallback, errors)
npm run check:resume-translation # offline: translation rules + /api/resume/translate with mocked providers
npm run check:gemini       # live Gemini call on a synthetic transcript; skipped without GEMINI_API_KEY
npm run build
```

## Map

| Route | Screen |
|---|---|
| `/` | Landing |
| `/onboarding` | Welcome → language → goal |
| `/interview` | Voice interview workspace |
| `/profile` | Review/edit/confirm extracted profile |
| `/resume` | Live resume builder, 3 templates, PDF via print |
| `/dashboard` | Completion, skills, jobs, gaps, roadmap |

Voice layer (`src/lib/voice/`):

- `voice-service.ts`: `startVoiceSession`, `handleTranscript`, `endVoiceSession`, `extractLiveProfile`, `demoProfile`
- `use-live-voice.ts`: the ElevenLabs React SDK session (WebRTC + conversation token) mapped onto `VoiceEvent`s
- `demo-session.ts`: labelled demo interviewer with the same `VoiceSession` interface (used only when ElevenLabs isn't configured)
- `types.ts`: normalised `VoiceEvent`s; the UI never touches SDK types

Server (`src/lib/server/`): `elevenlabs.ts` (token, transcript, origin guard), `extract-profile.ts` (schema, LLM provider, evidence check).

## Known shortcuts

- State persists to `localStorage`. Move it to a database when accounts exist.
- No rate limiting on the API routes yet. Add it before public launch.
