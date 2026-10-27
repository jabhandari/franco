# Franco

Franco is a React MVP shell for a French learning platform. The current app is authentication-first and uses a Node API backed by Supabase PostgreSQL for users, sessions, learner profiles, progress rows, attempts, and mistakes.

## Backend data model

The Supabase PostgreSQL storage model is documented in [`supabase/schema.sql`](./supabase/schema.sql), with a relationship overview and guidance in [`supabase/README.md`](./supabase/README.md). Use those files when working with backend tables and columns; they describe the Supabase database, not the browser API response format.

### Import the normalized dataset

With `DATABASE_URL` set to the Supabase PostgreSQL connection string in `.env`, run `npm run import:normalized` to insert the rows from `normalized-content.json`. The importer follows the foreign-key order and skips rows that already exist, so it can be safely rerun.

## Run locally

This project requires Node.js 22.12.0. If you use nvm, load the pinned version with:

```bash
nvm install
nvm use
```

Then install dependencies and start the app:

```bash
npm install
npm run dev
```

The API requires `DATABASE_URL` in `.env`. Transactional email uses the existing custom authentication implementation and the provider selected by `EMAIL_PROVIDER` on the **Render API service** (configure preview services separately):

| Variable | `gmail-api` (Render Free compatible) | `gmail-smtp` | `resend` (default) |
| --- | --- | --- | --- |
| `EMAIL_PROVIDER` | `gmail-api` | `gmail-smtp` | `resend` or unset |
| `EMAIL_FROM` | Required authorized sender: `Franco <frentinilearning@gmail.com>` | Same requirement | Defaults to `Franco <onboarding@resend.dev>`; verify a sender domain for external recipients |
| `GMAIL_CLIENT_ID` | OAuth client ID | Unused | Unused |
| `GMAIL_CLIENT_SECRET` | OAuth client secret | Unused | Unused |
| `GMAIL_REFRESH_TOKEN` | Sender's OAuth refresh token with `gmail.send` scope | Unused | Unused |
| `SMTP_HOST` | Unused | `smtp.gmail.com` | Unused |
| `SMTP_PORT` | Unused | `465` (implicit TLS) or `587` (required STARTTLS) | Unused |
| `SMTP_USER` | Unused | `frentinilearning@gmail.com` | Unused |
| `SMTP_APP_PASSWORD` | Unused | Google App Password stored securely | Unused |
| `RESEND_API_KEY` | Unused | Unused | Required |

**Use `EMAIL_PROVIDER=gmail-api` for Gmail delivery on Render Free.** The backend refreshes an OAuth access token and sends the existing email through Gmail's HTTPS API. Gmail must authorize the From address; entering an unrelated custom domain does not authorize it. The existing Gmail account and 2-Step Verification remain in use; its SMTP App Password is not an OAuth credential.

To configure Gmail API sending:

1. Enable Gmail API in a separate Google Cloud project for email, keeping the existing Google sign-in project/client separate. Configure the OAuth consent screen and request only `https://www.googleapis.com/auth/gmail.send`; while testing, add `frentinilearning@gmail.com` as a test user.
2. Create a **Web application** OAuth client with `https://developers.google.com/oauthplayground` as an authorized redirect URI. Client creation produces a client ID and client secret, **not a refresh token**.
3. In [Google OAuth Playground](https://developers.google.com/oauthplayground/), open settings, enable **Use your own OAuth credentials**, enter that client's ID/secret, and select **Offline** access. Authorize the `gmail.send` scope while signed in as `frentinilearning@gmail.com`, then exchange the authorization code for tokens. Store the resulting **refresh token**, not the short-lived access token, in `GMAIL_REFRESH_TOKEN`.
4. Add `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `EMAIL_PROVIDER=gmail-api`, and `EMAIL_FROM=Franco <frentinilearning@gmail.com>` to the target Render backend service's **Environment** settings. PR previews are separate services and need their own configuration. Save and redeploy code containing the `gmail-api` provider before testing it. Recipients do not authorize OAuth or become test users; only the sender authorizes mailbox access.
5. Resolve the OAuth publishing status before relying on unattended sending. Google's **Testing** status expires Gmail authorization/refresh tokens after seven days. Use an appropriate production configuration and complete verification if required for the use case; publishing and verification are separate, and refresh tokens can still be revoked or invalidated. See [Google's audience rules](https://support.google.com/cloud/answer/15549945?hl=en) and [OAuth token rules](https://developers.google.com/identity/protocols/oauth2).

After Gmail API delivery is verified, remove unused `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_APP_PASSWORD` from that service if SMTP fallback is not needed; revoke the unused App Password in Google if no other application uses it. Keep `EMAIL_PROVIDER`, `EMAIL_FROM`, and `FRONTEND_URL`. Keep existing **`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `GOOGLE_FRONTEND_URL`**: these enable Google sign-in and are independent of the new `GMAIL_*` sending credentials. Keep `RESEND_API_KEY` if retaining an operational Resend option, or remove it only when it is unused.

**`gmail-smtp` does not work on Render Free.** [Render blocks outbound ports 25, 465, and 587 on free web services](https://render.com/docs/free). SMTP remains available for hosts that permit it, including paid Render compute instances. Its host must be `smtp.gmail.com`, and `EMAIL_FROM` must contain exactly one mailbox matching `SMTP_USER` (bare or with a display name); the account stays environment-configured, not hardcoded. Resend remains available through HTTPS by selecting `resend` with its API key and authorized sender. No automatic fallback or retry is introduced: a send can fail after provider acceptance, so blind retries could duplicate mail. If Gmail throttles or suspends sending, reduce traffic and retry later; switch to Resend with a verified domain when quotas or deliverability make it necessary. Provider limits can change; check current account limits before expanding the beta. This is transactional delivery, not bulk mailing.

Keep Gmail OAuth credentials, SMTP credentials, and Resend keys exclusively in backend secrets, never `VITE_` variables or client code. Provider errors are sanitized before reaching logs; SMTP debug logging is disabled. Missing/invalid selected-provider configuration causes signup and email-request endpoints to return `503 email_unavailable`. SMTP connections and sends have bounded timeouts; Gmail API OAuth/send requests each time out after 15 seconds. Gmail API failures expose only a safe stage/status, such as `oauth_http_400` (check sender authorization/credentials), `send_http_403` (check Gmail API/scope/permissions), or `send_http_429` (throttling); provider response bodies and tokens are never logged. Send failures delete newly issued tokens; signup retains its existing enforcement-dependent behavior, while resend/reset keep generic responses to prevent account enumeration. A generic response does not confirm delivery. Watch sanitized server failure logs and provider dashboards; do not log email bodies or token links.

`FRONTEND_URL` defaults to `https://franco-dsh.pages.dev`; use `http://localhost:5173` locally. Franco Pages previews link back to their trusted preview origin. Verification tokens expire after 24 hours, reset tokens after one hour; both are single use. Reset invalidates existing sessions. Existing per-address/IP limits apply to all providers (5 per address/IP/scope per hour, 5 signup or 10 reset/verification requests per IP/scope, 20 total per IP). `ENFORCE_EMAIL_VERIFICATION=true` requires verification before login; changing providers does not change this flag. Google sign-in continues using Google's verified email claim.

After deployment, manually test signup, resend-verification, and forgot-password with at least two external recipients on different mailbox providers. Check displayed sender, inbox/spam receipt, frontend link origin, token reuse/expiration, password change, and old-session revocation. Real Gmail delivery remains a deployment verification step; local tests send no external mail. Use `gmail-api` or `resend` on Render Free; test SMTP only on a host that permits its ports.

Friend Race (`/race`) uses the same `DATABASE_URL`; the API applies its race-table migration at startup. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the web app's local or Cloudflare Pages environment to enable Supabase Realtime room notifications. These are the public project URL and anon key, never the service-role key. Without them, the race still works through API polling. The host signs in, creates an invite, saves the rules in the lobby, and starts once a friend joins. Guests can join by name without an account. Signed-in race answers count toward attempts and streaks; guest answers stay within the race. Unlimited-clock races give a disconnected opponent 10 minutes to return after one player finishes, then end as a forfeit. Rooms expire after 24 hours and expired player data is removed by the API cleanup.

```mermaid
flowchart LR
  Host[Signed-in host] -->|room and answers| API[Franco API]
  Guest[Invite-link guest] -->|room and answers| API
  API --> DB[(Supabase PostgreSQL)]
  Host <-->|public anon key: room nudges| RT[Supabase Realtime]
  Guest <-->|public anon key: room nudges| RT
  Host -. polling fallback .-> API
  Guest -. polling fallback .-> API
```

```mermaid
flowchart LR
  Browser[Franco web app] -->|signup / resend / forgot| API[Render API]
  API -->|hash and store one-use token| DB[(Supabase PostgreSQL)]
  API -->|EMAIL_PROVIDER| Mail[server/email.js]
  Mail -->|gmail-api: OAuth refresh over HTTPS| OAuth[Google OAuth token endpoint]
  Mail -->|gmail-api: send over HTTPS| GmailAPI[Gmail API]
  Mail -->|gmail-smtp: TLS and App Password| Gmail[Gmail SMTP]
  Mail -->|resend: API key| Resend[Resend]
  GmailAPI -->|verification or reset email| Inbox[User inbox]
  Gmail -->|verification or reset email| Inbox
  Resend -->|verification or reset email| Inbox
  Inbox -->|open link| Browser
  Browser -->|redeem token| API
  API -->|mark used / verify email or reset password and revoke sessions| DB
```


`npm test` includes provider tests using mocked Gmail API/SMTP calls and a local fake Resend endpoint (success, configuration, provider selection, and sanitized failures). To run the email flow integration test against a **local** PostgreSQL database, set `TEST_DATABASE_URL` to its connection string and run `node scripts/test-auth-email.mjs`. The test uses a local fake Resend endpoint and never sends mail externally.

To load the founding content dataset, run:

```bash
npm run import:normalized
```

`data/` is git-ignored; it only holds the optional SQLite staging file used by the legacy corpus importers (`npm run import:ud-gsd`, `npm run import:tv5`).

Then start the API and web app with `npm run dev`. If the browser still shows loading, verify `http://127.0.0.1:8787/api/health` returns `{ "ok": true }` and open the Vite URL printed in the terminal.

The dev command starts both services:

- React/Vite: `http://127.0.0.1:5173/`
- API: `http://127.0.0.1:8787/`

The legacy corpus importers stage into a local SQLite file at `data/franco.sqlite`; the API itself only reads from Supabase.

## Content API contract

The scraper-facing contract is [`schemas/content.v1.schema.json`](schemas/content.v1.schema.json). It is immutable: breaking changes require a new version. The same schema can be downloaded from `GET /api/content/v1/schema` and validated by the scraper before submission.

Set `CONTENT_API_KEY` in the API environment. Send it as `X-API-Key` to submit batches. The API validates and normalizes each batch, enforces idempotency, records exact and near-duplicate candidates, and stages accepted items as `pending_review`. Review actions are available through the versioned content API; only `published` items are returned by the published-item endpoint.

Example batch shape:

```json
{
  "schema_version": "content.v1",
  "batch_id": "ud-2026-09-15-01",
  "idempotency_key": "ud-2026-09-15-01-retry-safe",
  "source": {
    "id": "example-source",
    "name": "Example Source",
    "url": "https://example.com",
    "license": "CC BY 4.0",
    "attribution": "Example Source"
  },
  "items": []
}
```

Run the contract checks with `npm run test:content-contract`.

To refresh the French content from UD French GSD:

```bash
npm run import:ud-gsd
```

To import the public TV5MONDE exercise catalogue into its separate table:

```bash
npm run import:tv5
```

## Current MVP behavior

- Login and sign-up screens call the local API.
- User accounts and password hashes are stored in Supabase PostgreSQL.
- Browser sessions use a bearer token stored in `sessionStorage`.
- The signed-in app shell includes Home, Placement, Session, Content, Past questions, Progress, and Conversation views.
- Sessions are adaptive: `GET /api/me/session-plan?section=A1` returns a queue ordered by due SM-2 reviews, then new items at the learner's level, then weak-concept items, then exam practice and legacy drills. The client renders the queue in server order — no client-side shuffling of the queue itself (MCQ options still use Fisher–Yates).
- Every answered exercise reports `{ item_kind, item_id|legacy_ref, response, duration_ms, hint_used }` to `POST /api/me/attempts`, which grades server-side, updates SM-2 state (`learner_item_state`) and concept mastery, and reveals the correct answer only after grading.
- One renderer per item type lives in `src/components/exercises/`: multiple choice (reading/grammar), tap-to-order word order, typed spelling/dictation, pronunciation drills with audio + self-marking, writing prompts with rubrics, and speaking prompts with follow-ups.
- The Content view has Roadmap, Writing, Speaking, and Vocabulary tabs for levels A1–C2. Speaking lessons provide task-specific model phrases, word comparison, and a separate open-answer prompt within the existing Speaking tab. Roadmap concepts, writing/speaking items, and vocabulary topics come from the canonical track (`/api/content/v1/concepts`, `/api/content/v1/items`, `/api/content/topics?section=...`).
- A 10-question placement quiz (`/placement`) sets the learner's CEFR level via `POST /api/me/placement`; the profile refreshes immediately after.
- The 90-topic roadmap is seeded from `content/curriculum/topics.json` via `npm run seed:concepts`. Authored `*.lessons.json` files enter separate lesson and question tables as generated drafts; use the scoped editorial queue to review and publish. Old concepts are retired, preserving historical attempts. Prerequisites recommend sequence and never lock access.
- Past questions show all skills (reading, listening, language structures) with section tabs A1–C2.
- No fake user progress or mistakes are rendered.

## Optional speaking transcription

The full FRA-10 implementation and setup guide is [docs/FRA-10-speaking-transcription-plan.md](docs/FRA-10-speaking-transcription-plan.md). Create a Groq project and API key in the [GroqCloud Console](https://console.groq.com/keys), enable Zero Data Retention in [Data Controls](https://console.groq.com/settings/data-controls), and confirm current limits on the [Limits page](https://console.groq.com/settings/limits).

Copy the speech variables from [.env.example](.env.example) into the API environment, set GROQ_API_KEY there, and set SPEECH_TRANSCRIPTION_ENABLED=true. Keep the key out of Vite variables and browser code. The API startup migration creates the usage ledger; the equivalent SQL is in [supabase/migrations/002_speech_transcriptions.sql](supabase/migrations/002_speech_transcriptions.sql) for manual deployment. Speech recording requires HTTPS or localhost. Listen & repeat accepts a typed answer when recording is unavailable; Read aloud requires a recording and gives tentative pronunciation hints.

Content feedback uses `GROQ_API_KEY` on the API server. It tries Qwen first,
then GPT-OSS 20B if Qwen fails or returns invalid feedback. Set
`GROQ_FEEDBACK_MODEL` and `GROQ_BACKUP_FEEDBACK_MODEL` to change the models.
Configure the `SPEECH_FEEDBACK_*` limits in [.env.example](.env.example) to cap
each learner's daily requests and tokens. The API logs the serving model but
never the learner's answer. Keep the key out of Cloudflare Pages and `VITE_`
variables.

`free_text` is an open response: typed answers count toward Writing, spoken answers are transcribed and count toward Speaking, and both use the same content-feedback rubric. New items can carry `response.example` for an optional collapsible example. `speaking_prompt` is now Read aloud: its `prompt` and `response.expected` must contain the same exact phrase. The FRA-126 startup migration archives historical attempts from legacy exact-answer Free Text items, deletes only those items, and reclassifies existing open speaking prompts as Free Text once.

Conversation recordings can run for two minutes through `POST /api/speech/conversation/transcribe`. They use the same speech usage ledger and limits, with a nullable content item reference. A recording is sent to Groq only when the learner requests feedback; the transcript and scenario targets are then sent through the content-feedback service. Typed answers skip transcription.

## Learner API (implemented)

- `GET /api/speech/status` — authenticated transcription availability
- `POST /api/speech/transcribe?item_id=...` — authenticated audio upload and practice feedback
- `GET /api/me` — user + profile
- `GET /api/me/session-plan?section=A1` — adaptive queue (reviews → new → weak concepts → exam → drills)
- `POST /api/me/attempts` — grade an answer, update SM-2 + mastery, reveal the answer
- `POST /api/me/placement` — set CEFR level from the placement quiz
- `GET /api/me/progress` — SM-2 state, concept mastery, recent attempts
- `GET /api/me/review-due` — items due for review
- `GET /api/me/conversation-targets`

## Planned data sources

The UD French GSD treebank can be used later as an open corpus source for annotated sentence examples, subject to its CC BY-SA 4.0 license and attribution requirements:

https://universaldependencies.org/treebanks/fr_gsd/

The current A1-B2 labels are local difficulty sections generated from sentence length and UD annotations. UD French GSD does not provide official CEFR labels, so these should be improved later with CEFRLex/FLELex or a reviewed curriculum.

Do not scrape France Éducation international's official TCF/DELF sample pages: their terms
prohibit reproducing exam samples, and copyright is retained by FEI. The previous
`import:tcf-official` scraper was removed for this reason. Exam-style practice items must be
original content authored for this project (see the `src_original_authored` source).

TV5MONDE reports more than 4,000 free exercises across A1-B2. The importer stores the paginated catalogue links and metadata in `tv5_exercises`; only links and catalogue metadata may be stored, never exercise content. The activity itself remains on TV5MONDE.
