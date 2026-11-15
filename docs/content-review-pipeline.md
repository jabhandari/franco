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
reported Practice question offline with a recorded reason.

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
`content:ai-review`. These keys cannot publish; the human finalize scope and
exactly two approvals are unchanged. Human `content:review` alone cannot write
an AI verdict.

The `/api/content/v1/review/ai-queue` endpoint supplies blind `ai_1` / `ai_2`
pages. Stage 2 requires a first review and no second review, but receives no
first-stage verdict or findings. Duplicates include their status and exclude
rejected candidates. `/review/claim` reserves a version and stage for 60 minutes;
Groq skips live claims and completed reviews. `/review/ai-verdict` validates
findings, records the authenticated key name as the model, and clears the claim
without changing status. Identical retries are idempotent; conflicting writes
never overwrite the audit record.

Content creator tags come from the current revision's batch (`human`, `muse`,
`codex`); a matching AI creator cannot review its own content. Lesson, exam and
drill creators are unknown in v1, so self-review prevention is **not enforced**
for those kinds. Content revisions without a batch also have unknown creators.

Codex uses a courier: Muse fetches blind item JSON, briefs Codex without keys,
then submits Codex's returned verdict JSON using the Codex key. Codex does not
call the live API. See [operator setup and rotation](ai-reviewer-loop.md).
