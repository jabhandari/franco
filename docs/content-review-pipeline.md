# Content review pipeline

New Practice items, Learn lesson packs, exam questions and legacy drills are
private until they pass two independent AI reviews and a final review by a
person holding `content:review`. The AI checks can use external reviewer keys or different Groq models;
reviewer 2 receives the original question and duplicate candidates, not
reviewer 1's judgment. Every review is tied to a version or content hash.
Editing a question invalidates its previous results. Final publication checks
both approvals, the current version, structural answer data, lesson validity
and exact duplicate conflicts in one database transaction. Existing published
questions remain live; they become the baseline duplicate corpus.
When learner reports move a live question back to review, its review cycle
increments so the same wording still needs two fresh AI decisions. Reports are
counted per publication cycle, so old reports cannot immediately demote a
corrected question after it is republished.

`/review` partitions the queue by next step: AI review 1 (`ai_1`) awaits the
first review; AI review 2 (`ai_2`) has the first review and awaits the second.
After both reviews, either rejection goes to Needs fixes (`needs_fixes`),
otherwise the item goes to Final review (`final`). Published uses `published`.
The legacy `incoming` stage is an alias for `ai_1`, not a separate tab.
The final queue supports selection across pages; the client
submits batches of 100, and each batch is atomic. If a later batch fails, the
earlier published rows remain published and the still-selected rows can be
reviewed again. A human return deletes AI approvals, saved chunks and retry
errors for that
target and version, for every content kind. Requeueing an unchanged lesson
therefore requires two fresh AI reviews before publication. Direct content
publish, lesson bulk publish and `auto_publish`
requests are disabled at the API boundary.
The Published tab keeps learner reports visible and lets a reviewer take a
reported Practice question offline with optional evidence.

## Human overrides and revision loop

The shared `content:review` key remains the human gate. Final and Needs fixes
cards offer **Force publish with a human override**: enter your name and optional evidence in the shared text field. `POST /api/content/v1/review/force-publish`
accepts version-bound `items` and `reviewer`, with optional `note` and `override_note`. The studio sends the shared evidence as both notes; omitted `override_note` defaults to `note`, and empty override evidence is stored as null. It bypasses
only AI verdicts; changed versions (409), malformed answer data, invalid lesson
packs and exact duplicate conflicts (422) still refuse publication. Normal
`finalize` continues to require two approvals. The audit ledger stores the action,
evidence, reason, reviewer, exact version, and a snapshot of the overridden AI
reports/findings. Published cards expose that history, including after AI rows
have been cleared by a later return.

**Return for revision** records the reason and moves all four kinds to
`revision_needed`. It clears that version's AI reviews, chunks and retry errors.
Before cleanup, Return snapshots the AI reports in the ledger so a later
override can still name the findings it overrode. Returned items remain
visible in Needs fixes, with their return reason and
reviewer in Review history; workers exclude them until resubmitted. Open
**Edit and resubmit for AI review**, edit the supplied JSON, and provide name
and optional evidence before resubmitting. The API accepts `revision_json` (JSON string)
or an equivalent `revision` object at `POST /api/content/v1/review/resubmit`.
Unsupported fields, unchanged edits, malformed JSON, or invalid answer data
return 422. Every action locks the target and refuses a stale version with 409.

| Kind | Editable fields | Same-ID resubmission |
| --- | --- | --- |
| Content | `prompt`, `context`, `response`, `evaluation` | Creates a new immutable `content_revisions` row, increments `current_revision`, enters `pending_review`. Content contract validation applies. |
| Lesson | `pack_json` | Validates the whole lesson, increments `version`, enters `generated`. |
| Exam | `prompt`, `context`, `answer`, `choices` | Updates the existing question, enters `pending_review`; version changes with the question hash. |
| Drill | `prompt`, `answer`, `choices` | Updates the existing drill, enters `pending_review`; version changes with the question hash. |

Resubmission refreshes the search index and clears any AI results/chunks/errors
for the resulting version, including a legacy question edited back to historical
wording. It enters AI review 1 with no reusable approvals. No re-ingestion or
new duplicate item is required. Return and resubmit actions remain in the audit
history (the studio displays the latest 20 entries).

```mermaid
flowchart LR
  AI[AI review 1 and 2] --> Human[Human final verification]
  Human -->|Normal publish: two approvals| Live[Published]
  Human -->|Return with reason| Revision[Needs fixes: revision_needed]
  Revision -->|Edit same ID and resubmit new version| AI
  Human -->|Force publish: recorded override| Live
  Revision -->|Force publish loaded version| Live
```

Reviewer fields use labeled, theme-aware inputs. Browser diagnosis found that
text entry and pointer focus worked, but bare inputs inherited dark ink on a
dark panel. Dedicated studio styling gives text, placeholders, and focus rings
visible contrast. Only the reviewer name is required; optional evidence applies to every action, including force publish. The name is prefilled from the signed-in user, falling back to the last successful reviewer name in browser storage. Return without evidence records “Returned for revision”; take offline records just the reviewer name. Revision requirements are explained beside the editor. API failures
appear in an announced error area that scrolls into view.

See [FRA-217 validation and screenshots](evidence/fra-217/README.md). These are
local fixtures, not production data or proof of a deployed change. The new audit
columns are added by `20261115192822_review_studio_actions.sql` and the API's
idempotent startup migration path. No live database operations are needed from
the reviewer browser beyond the scoped API calls.

## Duplicate detection

The initial corpus scan reads the four question stores in keyset-paginated
chunks and builds `question_search_index`. New content updates only its rows.
Identity normalization folds accents with NFD mark removal and folds `œ`/`æ`
to `oe`/`ae`, consistently for tasks, choices and answers.
The index holds a normalized task, an exact SHA-256 hash, answer text and a
PostgreSQL trigram GIN index. On review, exact matches are retrieved by hash
and similar wording by the trigram index. The server compares at most 60
candidates per question. An exact match or conflicting answer to an already
published task blocks publication. Near matches are shown to AI reviewers and
the human reviewer; they are not automatically rejected because shared stems,
topic vocabulary and follow-up variants can be intentional.

This is an indexed candidate search, not an all-pairs comparison on every
request. The read-only `scripts/audit-question-duplicates.mjs` runs a separate
baseline audit and writes candidates outside the repository. It does not
change publication status.

Lexical similarity does not reliably find paraphrases with little word
overlap. The next scale step is a versioned multilingual embedding column
and an approximate-nearest-neighbor index (for example `pgvector` HNSW). An
ingestion worker would embed the question's task, context and choices once,
backfill existing questions in batches, then union the top lexical and vector
candidates before the two AI reviews. Keep exact hashes as a separate fast
gate. Store embedding model/version so changed models can be reindexed without
mixing vector spaces. Calibrate thresholds on labeled duplicate and
non-duplicate pairs, and measure recall separately by CEFR level and item
type. Neither embeddings nor an LLM can guarantee every semantic duplicate;
human review of the shortlist remains the final decision.

## Rollout and operations

The API startup migration adds the review ledger, status columns for new
legacy rows and the trigram index. Existing legacy rows are grandfathered as
published; later imports default to `pending_review`. On first startup the
index backfills in chunks. The accent-normalization deploy migration clears
`question_index_state` once, forcing the next index initialization to rebuild
stored hashes and normalized tasks; subsequent startups retain the rebuilt
index. The background AI worker stays paused unless
`CONTENT_AI_REVIEW_ENABLED=true` and `GROQ_API_KEY` are set on the API server.
Provider failures back off and retry without opening the publication gate.
`CONTENT_API_KEY` belongs only in the API environment and the reviewer's
browser, never Vite build variables or URLs. Render preview services have
separate environment settings.

## External AI reviewers

`CONTENT_AI_REVIEW_KEY_MUSE` and `CONTENT_AI_REVIEW_KEY_CODEX` bootstrap
hashed keys named `muse-ai-review` and `codex-ai-review`, with only
`content:ai-review`. These keys cannot publish. Normal human finalization still
requires two approvals; only an explicit human override bypasses AI verdicts.
Human `content:review` alone cannot write an AI verdict.

The `/api/content/v1/review/ai-queue` endpoint supplies blind `ai_1` / `ai_2`
pages. Stage 2 requires a first review and no second review, but receives no
first-stage verdict or findings. Duplicates include their status and exclude
rejected candidates. `/review/claim` reserves a version and stage for 60 minutes;
Groq skips live claims and completed reviews. `/review/ai-verdict` validates
findings, records the authenticated key name as the model, and clears the claim
without changing status. Identical retries are idempotent; conflicting writes
never overwrite the audit record.

Content creator tags come from the current revision's batch (`human`, `muse`,
`codex`, `claude`); a matching AI creator cannot review its own content. Lesson, exam and
drill creators are unknown in v1, so self-review prevention is **not enforced**
for those kinds. Content revisions without a batch also have unknown creators.

Codex uses a courier: Muse fetches blind item JSON, briefs Codex without keys,
then submits Codex's returned verdict JSON using the Codex key. Codex does not
call the live API. See [operator setup and rotation](ai-reviewer-loop.md).

## Agent proposals in Needs fixes

An agent fixes rejected/returned versions before humans decide whether to send
them back through review. `content_fix_proposals` stores revision or assessment,
key-derived `fixed_by`, complete addressed/disputed findings with reasons, and
pending/accepted/rejected status. RLS keeps proposals private like the review
ledger. One pending proposal is allowed per target/version; an identical
human-rejected proposal cannot be resubmitted. Submission and resolution lock
the target and share the Groq review lock, so a version cannot change mid-action.

Needs fixes exposes `fix_proposal` (id, type, fixed_by, findings, created_at) and
`fix_diff` (`field`, `before`, `after`). Diffs cover changed prompt, context,
answer, choices, response and evaluation fields; lessons list changed
`pack_json.<key>` values using bounded summaries and fingerprints for large
values. The studio renders these read-only beside the original question.
Manual JSON editing remains in the separate Edit and resubmit editor.

**Send to AI review** accepts a revision, runs the same validation/write path as
manual resubmission, and starts AI review 1 → AI review 2 → Final from scratch.
The new version has no AI reviews, saved chunks, retry errors or claims, and its
search index is refreshed. Content creates an immutable revision with
`metadata_json.fixed_by`; legacy kinds record `accepted_version` on the proposal
so claim, verdict and queue checks can resolve their fixer. The fixing agent is
excluded from both stages (409) and cannot see its fixes in its blind queue;
creator exclusions remain unchanged. The orchestrator routes re-review to the
other external agent and Groq. This adds no scheduler or review worker.

**Reject fix** discards the proposal while leaving the original in Needs fixes.
**Force publish** remains a version-bound human override for the original,
including when an assessment disputes findings and recommends publication.
Assessments have no edited question and cannot be accepted as revisions. Both
actions retain structural and duplicate gates. Audit history records proposal
submission/acceptance/rejection with reviewer, proposal ID and reasons using the
existing ledger columns. See [the fix pass contract](ai-reviewer-loop.md#agent-fix-pass-contract-fra-217).

```mermaid
flowchart LR
  Needs[Needs fixes: rejected or returned version] -->|Item JSON and all findings| Agent[Non-rejecting agent; Muse default]
  Agent -->|AI key: propose-fix| Proposal[(Private fix proposal)]
  Proposal --> Human[Read-only findings and field diff]
  Human -->|accept-fix: new version| AI1[AI review 1]
  AI1 --> AI2[AI review 2]
  AI2 --> Final[Human Final]
  Human -->|reject-fix| Needs
  Human -->|Assessment: explicit force publish| Live[Published original]
  Eligible[Other external agent plus Groq; fixer excluded] -.-> AI1
  Eligible -.-> AI2
```
