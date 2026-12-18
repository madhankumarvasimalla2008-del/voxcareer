# Vox agent setup for full / update / job-search session modes (manual, ElevenLabs dashboard)

The VOXCAREER app already sends these dynamic variables when it starts a conversation
(`src/lib/voice/session-context.ts`, via the SDK's `dynamicVariables`):

| Variable | Values the app sends | Default to configure in the agent |
|---|---|---|
| `profile_session_mode` | `full`, `update` or `job_search` | `full` |
| `profile_update_focus` | `none`, `skill`, `work_experience`, `project`, `achievement`, `certification`, `correction`, `career_interests_and_job_preferences` | `none` |
| `session_first_message` | One of three fixed greetings (see below) | `Welcome to VOXCAREER! Let's discover your skills and build your professional profile.` |
| `job_search_known` | `none`, or in `job_search` mode a short cleaned summary of the candidate's saved job choices and confirmed skill names (max 600 characters) | `none` |

Nothing else is sent apart from the existing `user_name` and `career_goal`. Keys and tokens are never sent.
Names, phone numbers, email addresses and the rest of the profile are never sent.

## Why the greeting is a variable

This agent allows **only the `language` override** (`first_message` override is off). The app therefore does not
send `overrides.agent.firstMessage`; it sends the greeting as `session_first_message`, and the agent's
first message must use that variable. Do **not** enable the first-message or prompt overrides for this.

## Steps (in this order)

1. **Agent → Dynamic variables:** add the four variables above with the defaults in the last column.
   Do this first. A prompt or first message that references a variable with no default fails to start whenever a
   client (for example the dashboard preview) doesn't send it.
2. **Agent → First message:** replace it with exactly:
   `{{session_first_message}}`
3. **Agent → System prompt:** paste `agent/vox-system-prompt.md` (everything below the HTML comment).
4. **Deploy the app to a public HTTPS URL** with `ELEVENLABS_TOOL_SECRET` set (see "Server setup" below).
   ElevenLabs can't reach `localhost`, so the webhook tools only work against a deployed URL.
5. **Workspace secret:** in ElevenLabs, add a secret (e.g. `voxcareer_tool_secret`) whose value is the same `ELEVENLABS_TOOL_SECRET`.
6. **Agent → Tools:** add the two webhook tools and the one client tool below.
7. **Agent → Advanced → Client events:** turn on `agent_tool_response`, so `/find-work` can show what Vox found
   (optional; without it Vox still reads the results, but the cards on screen don't follow the voice search).
8. **Test in the dashboard preview.** It sends no variables, so it should use the defaults and run a full interview.
9. **Publish** the agent version yourself. The app never publishes agent changes.

## Greetings the app sends

- full: `Welcome to VOXCAREER! Let's discover your skills and build your professional profile.`
- update: `Welcome back! What would you like to add or update in your profile today?`
- job_search: `Hello! I'm Vox. I can help you find work. What kind of work are you looking for?`

## Server setup (before adding the tools)

| Environment variable | Where | Purpose |
|---|---|---|
| `ELEVENLABS_TOOL_SECRET` | Server only (hosting provider's env settings) | Shared secret ElevenLabs sends with every webhook call. At least 32 random characters, different from `ELEVENLABS_API_KEY`. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `GEMINI_API_KEY` | Server only | Unchanged |

Never prefix it with `NEXT_PUBLIC_`. The endpoints refuse every request (503) while the secret is unset, shorter
than 32 characters, or equal to the ElevenLabs API key. The value is compared in constant time and never logged or returned.

Endpoints (replace `https://YOUR-DOMAIN` with the deployed HTTPS origin; never `localhost`):

- `POST https://YOUR-DOMAIN/api/tools/search-jobs`
- `POST https://YOUR-DOMAIN/api/tools/job-details`

Both need the request header `x-voxcareer-tool-secret: <secret>` and `Content-Type: application/json`.
In the tool's **Headers** section, add `x-voxcareer-tool-secret` and set its value from the workspace secret, not as plain text.

The browser's own `POST /api/jobs/search` is unchanged and still same-origin only; the secret doesn't open it.

## Job search tools

The agent only gets job data from these endpoints, which only return records from the configured job source
(`src/lib/server/job-source.ts`; today the 12 fictional DEMO listings). The server never knows who the candidate is:
it takes no candidate id, skills or permissions, and rejects any extra field.

### 1. `search_jobs` (Webhook, POST)

Description: "Search the job listings. Pass only what the candidate said. Returns up to 3 jobs."
Body parameters (all optional; describe each as below):

| Name | Type | Description for the LLM | Validation |
|---|---|---|---|
| `category` | string | Kind of work the candidate wants, e.g. electrician, driver | ≤ 60 chars; matched to a known category, unknown ones get a note |
| `location` | string | Town or city, or "anywhere" | ≤ 60 chars; "Remote" jobs always count |
| `employment_type` | string | full_time, part_time or contract | also accepts "Full time", "part-time" |
| `min_monthly_salary` | number | Lowest pay they need, in rupees per month | integer 0 to 1,000,000 |
| `availability` | string | When they can start | ≤ 80 chars; accepted but not used to filter (listings have no start dates; a note says so) |

Response `200`:

```json
{
  "criteria": { "category": "Electrician", "location": "Hyderabad", "employment_type": "Full-time", "min_monthly_salary": 15000, "availability": null },
  "notes": ["No Plumber jobs in Warangal right now. There are some in: Bengaluru."],
  "results": [{
    "id": "demo-electrician-1", "title": "House Electrician", "employer": "Brightline Electricals (fictional)",
    "location": "Hyderabad", "category": "Electrician", "employment_type": "Full-time",
    "salary": "₹18,000 – ₹24,000 per month", "monthly_max": 24000,
    "demo": true, "verified_employer": false, "experience_required": 1,
    "required_skills": ["House wiring", "Safety", "Fault finding"], "pays_enough": true,
    "summary": "House Electrician at … This is a demo example, not a real vacancy. The employer is not verified."
  }],
  "total_matching": 1, "all_demo": true,
  "notice": "These are DEMO examples, not real vacancies. Applying saves on this device only; nothing is sent to an employer."
}
```

`results` holds 0 to 3 jobs. `pays_enough` is `null` when no salary was given. `notice` is `""` when there are no results.

### 2. `get_job_details` (Webhook, POST)

Description: "Details of one job returned by search_jobs, to answer the candidate's questions about it."
Body parameter: `job_id` (string, required; letters, digits and dashes, ≤ 80 chars).

Response `200`:

```json
{ "id": "demo-plumber-1", "title": "Plumber", "employer": "FlowFix Services (fictional)", "description": "…",
  "responsibilities": ["…"], "working_hours": "…", "application_requirements": ["…"],
  "demo": true, "verified_employer": false,
  "how_to_apply": "Apply on the VOXCAREER screen. This is a demo: the application is saved on this device and not sent to any employer." }
```

Employer contact details are never returned.

### Error responses (both webhooks; body is always `{ "error": "…" }`)

| Status | When |
|---|---|
| 400 | Body isn't JSON, a field has the wrong type or length, or the body has an unknown field. Adds `"fields": [names]`; the values sent are never echoed. |
| 401 | `x-voxcareer-tool-secret` missing or wrong |
| 404 | `get_job_details`: no listing with that id |
| 405 | Not a POST |
| 410 | `get_job_details`: the listing has expired, so it must not be offered |
| 500 | Unexpected server error (generic message; details not exposed) |
| 503 | `ELEVENLABS_TOOL_SECRET` not configured safely on the server |

### 3. `open_application` (Client, Wait for response on)

Description: "After the candidate says they want to apply, open the application screen for that job so they can check it and give consent."
Parameter: `job_id` (string, required).

The browser opens the consent screen only for a job currently shown on `/find-work`. It never creates or sends an
application. The candidate reviews what will be shared and must tap yes. Today that saves a DEMO record on their
device only. Delivery to real employers still needs a secure backend operation.

The client tool only exists while the conversation runs on `/find-work`. On other pages the SDK answers
"not defined on client".

Note: the full greeting no longer asks for the language in the first message; the prompt tells Vox to ask it next.
