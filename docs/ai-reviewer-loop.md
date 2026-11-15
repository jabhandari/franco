# AI reviewer operator loop

Muse and Codex can record the two AI checks through the API. Samyak keeps the
human `content:review` credential and performs final publication. This adds no
paid service, API billing, plan upgrade or purchased usage.

## Set up credentials

1. Generate two separate random secrets on the operator's trusted machine
   (`openssl rand -hex 32`, once per secret). Never commit the results or put
   them in chat, tickets, logs or PRs. Keep them in the secure vault.
2. Set Render API environment variables `CONTENT_AI_REVIEW_KEY_MUSE` and
   `CONTENT_AI_REVIEW_KEY_CODEX` through its private environment settings.
   Restart the API. `migrate()` inserts SHA-256 hashes only, with names
   `muse-ai-review` / `codex-ai-review` and scope `content:ai-review` only.
   Missing variables are silently skipped. Existing revoked rows stay revoked.
3. Give Muse access to both plaintext credentials through the secure vault
   only. Codex never receives a credential. Keep the human credential separate.
4. On a trusted database console, verify
   `SELECT name, key_hash, scopes FROM content_api_keys;`.
   Locally compare the stored hash with
   `printf '%s' "$CONTENT_AI_REVIEW_KEY_MUSE" | sha256sum` (and the Codex
   variable). This is the no-newline equivalent of echo -n piped to sha256sum.
   Disable shell tracing; never echo the credential itself.
5. To revoke, set the relevant row's `revoked_at=NOW()` using its ID. To rotate,
   revoke the old row, replace its Render variable with a newly generated
   secret, and restart. Changing an environment variable alone adds a new key;
   it does **not** revoke the old one. Remove the variable to prevent bootstrap
   insertion, but still explicitly revoke the old row. Boot never unrevokes it.

## Periodic review

All routes below use the private `x-api-key` header and the prefix
`/api/content/v1/review`. Never include credentials in URLs or review briefs.

1. Muse polls `GET /ai-queue?stage=ai_1&limit=50&offset=0`. For check 2 use
   `stage=ai_2`. Limit is 1–100; offset is a nonnegative integer. Page through
   the queue; re-fetch after mutations because offsets can move.
2. Claim with `POST /claim`, body `{kind,id,version,stage}` where stage is the
   integer 1 or 2. Use the version from the queue unchanged. A claim lasts
   60 minutes; the same key can refresh it. Another reviewer gets 409 until
   expiry. If the Groq worker is already reviewing, retry a 409 later.
3. Review the supplied questions, level, lesson explanation (where present),
   and duplicates. Check 2's queue contains no check-1 verdict or findings.
   Duplicate matches include `other_status`; rejected duplicate candidates are
   excluded. Claim fields `claimed_by` and `expires_at` appear only while live.
4. Submit `POST /ai-verdict`, body `{kind,id,version,stage,verdict,findings}`.
   Verdict is `approve` or `reject`; findings are objects with `question_id`,
   `issue`, `reason`. IDs must belong to current questions. Issue and reason
   must be nonempty and are capped at 120 and 1000 characters. Rejection needs
   a finding. Never supply reviewer identity: the server uses the key name.
5. A successful write returns 200 and clears the claim. An identical replay
   returns 200 without another record; a different submission for an occupied
   stage returns 409. Changed versions return 409; invalid input, creator
   conflicts and targets outside review return 422; missing targets return 404.
   Review submission never changes publication status.
6. Samyak inspects both checks and uses the existing human finalize flow.
   Two approvals and the human `content:review` call are still required.

## Codex courier

Muse fetches and claims the appropriate stage using the Codex credential from
the vault. Muse hands Codex **only the blind item JSON** in a brief: no headers,
credentials, previous verdicts or findings. Codex returns verdict JSON to Muse;
Muse submits it using `CONTENT_AI_REVIEW_KEY_CODEX`. The audit model is then
`codex-ai-review`. Codex never calls the live API directly: its sandbox cannot
reliably reach it. Run Codex on the pinned GPT-6.1 Sol monthly-plan runner only;
do not enable API-key billing or paid usage.

## Creator limitation and audit

Ingestion accepts `creator` of `human`, `muse` or `codex` (default `human`).
Content items resolve this tag through their current revision's batch. Muse
cannot review a `muse` item; Codex cannot review a `codex` item. These tags are
operator-supplied provenance, not independently verified authorship.
Lesson, exam and drill creators are **unknown (null) in v1**: their verdicts
are allowed, and self-review prevention cannot be enforced for those kinds.
A content revision with no batch also has an unknown creator.

The stored `model` is the authenticated key name verbatim. Keys are checked for
revocation on every call. AI keys cannot finalize, and human review keys alone
cannot submit AI verdicts. Groq remains enabled when configured, skips live
claims and completed stages, and shares a database lock with API writes.
The database-free `node scripts/test-ai-reviewer.mjs` runs in CI; it exercises
handlers with a query double, not PostgreSQL or a live deployment. Deployment
verification should include actual concurrent requests and revocation checks.

```mermaid
flowchart LR
  Vault[Secure vault] --> Muse[Muse operator / courier]
  Muse -->|blind item JSON| Codex[Codex monthly-plan runner]
  Codex -->|verdict JSON| Muse
  Muse -->|scoped claim and verdict| API[Node API]
  Groq[Existing Groq worker] -->|same review lock| API
  API -->|claims and versioned verdicts| DB[(PostgreSQL)]
  Samyak[Samyak] -->|human finalize credential| API
```
