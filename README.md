# VOXCAREER

**Your Voice. Your Talent. Your Opportunity.**: a voice-first, multilingual career platform built with ElevenLabs.

Next.js 16 · TypeScript · Tailwind 4 · shadcn/ui (Base UI) · Framer Motion · Lucide

## Run

```bash
npm install
# Local database for demo accounts (Docker), once:
docker run -d --name voxcareer-postgres --restart unless-stopped -e POSTGRES_USER=voxcareer -e POSTGRES_PASSWORD=<choose one> \
  -e POSTGRES_DB=voxcareer -p 127.0.0.1:54330:5432 -v voxcareer-pgdata:/var/lib/postgresql/data postgres:17-alpine
# .env.local: DATABASE_URL=postgres://voxcareer:<password>@127.0.0.1:54330/voxcareer
npm run db:migrate   # creates the tables (db/schema.sql, safe to re-run)
npm run dev          # http://localhost:3000
```

### Demo accounts

**Demo authentication, not production-grade identity verification.** Anyone can create an account with a name, email and password: the email is never verified and there is no password recovery. Use sample data only. It exists so each tester keeps their own profile, resume, translations, interviews and job activity between visits and devices.

- Database: Postgres via `DATABASE_URL` (Neon in production, Docker locally). Schema in `db/schema.sql`: `demo_users`, `demo_sessions`, `demo_profiles` (one per user, versioned), `demo_interviews`, `demo_rate_limits`. Only the server talks to it (`src/lib/server/accounts.ts`), and every query is scoped to the session's user.
- Passwords: Node `crypto.scrypt` with a random salt per password, compared with `timingSafeEqual`. 8+ characters with letters and digits.
- Sessions: a random 32-byte token in an httpOnly, SameSite=Lax cookie (Secure in production), 30 days. The database stores only its SHA-256. Logout deletes it.
- Every API route except the ElevenLabs webhook tools requires a session (`requireUser`, 401 otherwise). `src/proxy.ts` only redirects visitors without the cookie to `/login`.
- Saves are debounced and name the version they started from: a stale tab or second device gets a conflict ("Load latest" / "Keep this tab's version") instead of overwriting newer data. Closing the tab with unsaved changes asks first.
- A profile left in this browser's localStorage by an earlier version is offered for migration after login. It is never copied automatically; the browser copy is removed only after the account copy is verified.
- Rate limits (Postgres table `demo_rate_limits`, so they hold across serverless instances; keys are hashes, no IPs or emails stored): 30 login attempts per IP per 15 min, 8 failed logins per email+IP per 15 min (a successful login clears it; checked before the password), 10 new accounts per IP per hour. Answered with 429 and `Retry-After`. The IP comes from Vercel's `x-real-ip`/`x-forwarded-for`, which the platform sets.
- Interview history: at most 512 KB per save (413), 2,000 lines per interview and 200 saved interviews per account (400).
- Settings: **Reset demo data** empties the account (profile, resume, translations, transcripts, interview history, job activity) and keeps the login. **Delete demo account** removes the account and everything in it.

### Neon (production)

1. The Vercel Neon integration sets `STORAGE_DATABASE_URL` (the app reads it first, then `DATABASE_URL`). Keep it server-only.
2. Pull it locally without printing it, e.g. `npx vercel env pull .env.vercel.local --environment=production` (gitignored by `.env*`).
3. Identify the target and check the schema, read-only: `npm run db:inspect -- --env .env.vercel.local`. It shows the host, Neon endpoint (and project, when the server exposes it), database, and whether `db/schema.sql` is applied. Confirm the endpoint belongs to the intended Neon project in the Neon console (project → Branches → Computes).
4. Migrate only the confirmed target: `EXPECTED_NEON_ENDPOINT=<ep-…> EXPECTED_NEON_PROJECT=<project id> npm run db:migrate -- --env .env.vercel.local`. It refuses a Neon database that doesn't match, applies the schema in one transaction, and verifies it.
5. Redeploy. The auth routes answer 503 while no database variable is set.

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
- API routes accept **same-origin browser requests only** (`assertSameOrigin`) from a signed-in demo account (`requireUser`). Conversation IDs are unguessable and limited to your agent.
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
npm run check:accounts     # offline: migration, merge and redirect helpers (src/lib/cloud.ts)
npm run check:db           # LOCAL database: hashing, sessions, isolation, conflicts, reset, delete (test users removed)
npm run test:limits        # HTTP, needs the app + local database: interview limits (413/400) and login/registration rate limits
npm run test:accounts      # browser, needs npm run dev + local database: register, migrate, reopen, second device, isolation, delete
npm run test:resume-lang   # browser, needs npm run dev + local database: language switcher + PDF (translation API mocked)
npm run check:gemini       # live Gemini call on a synthetic transcript; skipped without GEMINI_API_KEY
npm run build
```

## Map

| Route | Screen |
|---|---|
| `/` | Landing |
| `/register`, `/login` | Demo account sign-up and login |
| `/settings` | Name, saved copy, interview history, reset demo data, delete demo account |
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

- Demo accounts only: no email verification or password recovery. Replace with a real identity provider before handling real candidates.
- No rate limiting on the API routes yet. Add it before public launch.
