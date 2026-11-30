Verdict: APPROVED

FRA-227 local implementation review: no P0/P1 findings. PostgreSQL integration remains a CI gate; it was not run locally.

Not orchestrating: direct implementation, no workers. Base: `faa23475a24e619162b803f13c0e8dbaf8a6e89b`; branch: `FRA-227/remove-legacy-exam-questions`. Local commit only; no push, PR, merge, Linear changes, or hosted migration.

- Removed the legacy Practice section, count contribution, inventory fetch, unused FRA-224 matching helper, archive page/route, Session entry, endpoints, grading, race source, review kind, progress joins, duplicate corpus, schema/bootstrap definitions, and import consumers.
- Races retain the existing published choice/word-order content pool. Review retains content/lesson/drill. The API contract and review UI types agree.
- Kept historical learner attempts in the database and typed their retired kind on read responses. New attempt submissions reject that kind. Recent mistakes omit retired targets.
- Historical SQL migrations are unchanged. Two API startup SQL files now contain the still-required review setup and choice backfill without the retired table; startup cannot recreate it or execute obsolete statements against it.
- Deleted the unused legacy text-cleanup module. Converted the touched levels presenter test to TypeScript.
- Mock exam services, variants, content batches, and grading were untouched. The regional content-based Session stage remains intact and its existing tests pass.

Archive: **JSONL**, [archive/FRA-227-legacy-exams.jsonl](archive/FRA-227-legacy-exams.jsonl). A read-only Supabase query exported **48 complete question rows and 53 complete historical attempts**, ordered by ID, from project `mgmctqarqdrplprggddm`. One snapshot supplied both datasets and their PostgreSQL JSONB fingerprints. The first JSONL record is the manifest; subsequent records carry `table` and `row`. All 53 references resolve within the archive. No attempt history was deleted. SHA-256: `cce0f1658fa0d333c71486713e560f80df7b7098554ac5c16b9a62955b144fa8`.

The drop migration locks both source tables and refuses nonempty data unless both fingerprints match this archive. Before applying it anywhere, stop legacy writers and deploy the consumer removal. If data has changed, export both datasets again, commit the archive, and update the fingerprints; do not bypass the guard. The migration drops only the legacy table, clears its derived search entries, requests index rebuilding, and expires active rooms using the retired source. Learner history and review audit records remain. No hosted drop was executed in this run.

The installed Supabase CLI could not create a file because its telemetry directory is read-only; the new migration file was authored locally. No old migration was edited.

```mermaid
flowchart LR
  Practice --> API
  Race --> API
  Review --> API
  API --> Content[content_items / content_revisions]
  API --> Lessons[curriculum_lessons]
  API --> Drills[exercise_items]
  Content --> Progress[learner progress]
  History[learning_attempts retained] --> Progress
  Legacy[Legacy question rows + historical attempts] --> Export[Offline JSONL archive]
  Export --> Guard[Fingerprint guard before table drop]
```

Checks used pinned **Node 22.12.0** (available through a temporary npm runtime; nvm was not installed). Commands ran without output pipes; actual process exit codes were captured.

| Check | Exit | Evidence |
| --- | --- | --- |
| `npm ci` | 0 | `/tmp/fra227-npm-ci.log` |
| `npm run lint:ui` | 0 | `/tmp/fra227-lint.log` |
| `npm run typecheck` | 0 | `/tmp/fra227-typecheck.log` |
| `npm test` | 0 | `/tmp/fra227-test.log` |
| `npm run build` | 0 | `/tmp/fra227-build.log` |
| Browser assertions | 0 | `/tmp/fra227-browser.log`, `/tmp/fra227-browser-before.log` |
| `git diff --check` | 0 | No whitespace errors |
| PostgreSQL integration | Not run | No local PostgreSQL; CI runs the existing API suites plus `scripts/test-exam-retirement.mjs` |

Regression coverage includes content-only Practice requests/counts/pagination/filter/error behavior, the existing race selector and content grading, default versus regional Session plans, JSONL fingerprint/reference integrity, removed endpoint/submission behavior, and CI-only archive guards/rollback/history retention/restart/idempotence.

The initial dependency install hit a sandbox binary-execution restriction; retry succeeded. The first test attempt hit tsx's sandbox IPC restriction; required checks then ran with local socket access. Browser automation setup and two test fixtures were corrected before final verification. No content import, publish, sync, seed, AI-provider, or billing operation ran.

Search audit: zero table-name occurrences in runtime `server/` and `src/`; zero retired page/component/source symbols in runtime code or scripts. The literal whole-repo searches necessarily still find the protected historical migrations and the pre-existing architecture listing in `AGENTS.md`; these were left unchanged as instructed. The new drop migration and archive/integrity tests intentionally name the retired table.

Code-review checklist: ticket criteria checked against the branch point; FRA-21 lint and FRA-16 component usage pass; no new styling or public component props; presenter changes stay pure and their tests remain wired; new frontend test conversion follows TypeScript rules; auth and content scopes unchanged; migration/archive and API contract reviewed; all four local gates green. Rendered evidence was inspected. ReviewQueue's removed branch was unreachable for remaining kinds; Session's removed entry has no replacement visual state.

Screenshots use the real app at this working tree and a temporary base snapshot, with deterministic API fixtures (not live API integration). Practice: 1440×1100 desktop and 390×844 mobile, both themes; two content questions after versus three questions including the legacy section before. Inspected for gaps, counts, dead links, horizontal overflow, and browser exceptions. Race host lobby offers only Lesson exercises after. Full-page mobile captures retain the fixed navigation at the viewport boundary. Images are outside Git.

| View | Before | After |
| --- | --- | --- |
| Practice, light desktop | `/tmp/fra227-screenshots/before-practice-light-desktop.png` | `/tmp/fra227-screenshots/practice-light-desktop.png` |
| Practice, dark desktop | `/tmp/fra227-screenshots/before-practice-dark-desktop.png` | `/tmp/fra227-screenshots/practice-dark-desktop.png` |
| Practice, light mobile | `/tmp/fra227-screenshots/before-practice-light-mobile.png` | `/tmp/fra227-screenshots/practice-light-mobile.png` |
| Practice, dark mobile | `/tmp/fra227-screenshots/before-practice-dark-mobile.png` | `/tmp/fra227-screenshots/practice-dark-mobile.png` |
| Race lobby, light desktop | `/tmp/fra227-screenshots/before-race-lobby-light-desktop.png` | `/tmp/fra227-screenshots/race-lobby-light-desktop.png` |
| Race lobby, dark desktop | `/tmp/fra227-screenshots/before-race-lobby-dark-desktop.png` | `/tmp/fra227-screenshots/race-lobby-dark-desktop.png` |

## Archive re-export follow-up — 2026-11-29

Verdict: APPROVED — local diff review found no P0/P1 findings.

Not orchestrating: one sequential read-only export and verification task. Branch: `FRA-227/reexport-archive-fingerprints`. Actual starting HEAD: `1d99d29` (one existing question-generator commit after the brief's `bd891a9`); existing work was preserved. This follow-up changes only the archive, migration fingerprint literal, archive-test counts/output, and this run log. Local commit only; no push, PR, or merge.

Production project: `mgmctqarqdrplprggddm`. Exact Postgres snapshot/export time: **2026-11-29 10:03:45.024635+00**. Supabase MCP `execute_sql` ran one SELECT returning complete rows, counts, timestamps and both fingerprints from the same statement snapshot. No database writes or production migration ran.

| Table/filter | Rows | Postgres-computed MD5 |
| --- | --- | --- |
| `public.exam_questions` | 48 | `9ee37fcf3e86a32b8336798899b82cbc` |
| `public.learning_attempts WHERE item_kind='exam_question'` | 59 | `c13d734bcc135513a22689b7ab9083c6` |

Both fingerprints used the migration's exact expressions, evaluated inside Postgres:

```sql
SELECT md5(COALESCE(jsonb_agg(to_jsonb(q) ORDER BY id)::text, '[]')) FROM public.exam_questions q;
SELECT md5(COALESCE(jsonb_agg(to_jsonb(a) ORDER BY id)::text, '[]')) FROM public.learning_attempts a WHERE item_kind='exam_question';
```

The questions table is unchanged: all 48 rows and its fingerprint match the Nov 15 export. All 53 previously archived attempts match their live rows; six new attempts were inserted into the ID-sorted archive. Every original row line was retained verbatim, with no history removed or overwritten. The manifest now records this snapshot time, counts and hashes. The unchanged questions hash remains in the migration; only the attempts hash literal differs. No other migration text changed. The integrity test now expects 59 attempts and still verifies both fingerprints, unique IDs and complete legacy references.

Final verification used pinned Node **22.12.0**, downloaded under `/tmp` (nvm unavailable). Commands had no output pipes; exit codes below are the actual process results.

| Check | Exit | Result |
| --- | --- | --- |
| `npm ci --onnxruntime-node-install-cuda=skip` | 0 | Locked dependencies installed; optional CUDA disabled after upstream download 404 |
| `node scripts/test-exam-archive.mjs` | 0 | 48 questions, 59 attempts; fingerprints and references match |
| `node scripts/test-exam-retirement.mjs` | 0 | Disposable local PostgreSQL 17 on `127.0.0.1:55432`; guards, rollback, removal, retained history and restart pass |
| `npm run lint:ui` | 0 | UI boundary passes |
| `npm run typecheck` | 0 | TypeScript passes |
| `npm test` | 0 | Full pretest/test/posttest chain passes |
| `npm run build` | 0 | Production build and postbuild checks pass |
| `git diff --check` | 0 | No whitespace errors |

Initial attempts exposed missing dependencies, tsx socket restrictions, and absent local PostgreSQL. Tests/build passed after dependency installation and local socket access. PostgreSQL was installed only under `/tmp`, run under the existing unprivileged `nobody` account; an initial integration attempt exhausted the 512 MB temporary filesystem. Removing this run's download cache freed space, and the unchanged integration test then passed. Production was never used for integration tests.

Code-review checklist: acceptance criteria checked against the starting commit; all original archive records preserved, live export fully represented and ID-sorted; manifest and migration hashes agree; migration diff is one hash literal only; test counts agree. FRA-21 lint passes; FRA-16, presenters, frontend TypeScript changes and screenshots are inapplicable because there are no UI/runtime code changes. Auth/API scopes, data flows and dependencies in the repository are unchanged. All four gates were run and passed. No content import, publish, sync or seed operation ran; no API-key model billing or paid service was used.

**Deploy timing:** legacy exam practice can still write new attempts. This archive certifies the exact snapshot above; any subsequent attempt can invalidate the migration guard again. The orchestrator should merge and deploy promptly with legacy writers stopped as required by the existing migration comment. No guard was bypassed.
