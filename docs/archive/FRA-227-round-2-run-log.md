# FRA-227 round 2

Live state first — read-only Supabase MCP execute_sql, production project mgmctqarqdrplprggddm, 2026-12-06 06:49:29.890409+00:

- public.exam_questions: 0 rows; questions_md5 d751713988987e9331980363e24189ce.
- public.learning_attempts WHERE item_kind='exam_question': 59 rows; attempts_md5 c13d734bcc135513a22689b7ab9083c6.
- Both hashes computed in PostgreSQL with the migration's exact expressions.
- The table exists but is empty. This looks consistent with dropped-then-recreated, rather than intact questions with drifted attempts. Attempts have the same fingerprint as Nov 29. This observation does not establish when, how, or by whom the empty table was created.

Recorded before choosing reconciliation. Preserve the complete Nov 29 archive in FRA-227-legacy-exams-20261129.jsonl; refresh the primary archive to the live snapshot. No production mutations authorized or performed.

Snapshot and reconciliation:

- Export time: 2026-12-06 06:49:59.733910 UTC (PostgreSQL statement_timestamp).
- Counts/hashes unchanged from the initial observation: 0 / 59, d751713988987e9331980363e24189ce / c13d734bcc135513a22689b7ab9083c6.
- A single read-only SELECT exported both ordered row arrays, counts and fingerprints together. No client-side computation was used to select migration literals.
- FRA-227-legacy-exams-20261129.jsonl is a byte-for-byte copy of the previous committed archive, including its manifest, 48 questions and 59 attempts.
- FRA-227-legacy-exams.jsonl now contains the live manifest and 59 attempts; the questions array is empty. Every live attempt equals its Nov 29 historical row. Both files remain id-sorted within each table.
- Only the questions hash literal changed in the migration. The attempts literal already equals production and remains unchanged. No other migration text changed.
- Integrity test retains fingerprint verification of every live row, adds fingerprint and fixed-count verification for the historical copy, checks both manifests' counts, sorting and unique IDs, compares all attempts across snapshots, and verifies live migration literals. Surviving attempts resolve to historical question IDs, since no live questions remain. This preserves referential coverage without pretending the live table contains historical questions.

Verification environment: Node 22.12.0 from the cached npm runtime; nvm is unavailable. Disposable PostgreSQL 19.0 installed under /tmp/fra227-round2-pg, running as existing user nobody on localhost:55427. No production migration or writes, no content pipeline operations.

Dependency setup: initial npm ci failed (exit 1), including optional ONNX CUDA download TLS failure. Retried pinned Node npm ci with ONNXRUNTIME_NODE_INSTALL_CUDA=skip; exit 0. No dependency or lockfile changes. All command results below are actual process exit codes captured directly without pipes.

Read-only fingerprint expressions (unchanged from the guard):

```sql
SELECT md5(COALESCE(jsonb_agg(to_jsonb(q) ORDER BY id)::text, '[]')) FROM public.exam_questions q;
SELECT md5(COALESCE(jsonb_agg(to_jsonb(a) ORDER BY id)::text, '[]')) FROM public.learning_attempts a WHERE item_kind='exam_question';
```

Review checklist against branch point 34fa461:

- Ticket: live-first observation recorded; empty-table reconciliation preserves every Nov 29 row; manifest/literals match PostgreSQL; no production mutation.
- Correctness: historical copy byte-identical to HEAD; live attempts structurally identical to all historical attempts; live rows hash to manifest; only one literal differs because attempts did not drift.
- FRA-21/FRA-16, TypeScript, presenters: no src changes; UI lint/typecheck passed. No visual changes; screenshots not applicable.
- API scopes/auth: unchanged. Migration safety guard, lock, transaction, history retention and scope are unchanged.
- Dependency install completed with optional CUDA download skipped; no dependency edits. Local-only work, no push/PR/merge.

Final gates:

| Command | Exit code | Output |
| --- | --- | --- |
| `ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci` | 0 | /tmp/fra227-r2-ci.log |
| `node scripts/test-exam-archive.mjs` | 0 | /tmp/fra227-r2-archive.log |
| `TEST_DATABASE_URL=<disposable localhost:55427/retirement> node scripts/test-exam-retirement.mjs` | 0 | /tmp/fra227-r2-retirement.log |
| `npm run lint:ui` | 0 | /tmp/fra227-r2-lint.log |
| `npm run typecheck` | 0 | /tmp/fra227-r2-typecheck.log |
| `npm test` | 0 | /tmp/fra227-r2-test.log; 59 passed, 0 failed, plus pretest/posttest green |
| `npm run build` | 0 | /tmp/fra227-r2-build.log; Vite and postbuild checks green |
| `git diff --check` | 0 | No whitespace errors |

Retirement integration confirmed rejection of unarchived questions and attempts, rollback preservation, successful empty-source removal, retained learner history, idempotence and startup/restart behavior. No production migration was executed. npm test ran its normal content-generation checks in check-only mode; no import, ingest, publish, sync or seed command was run.

Verdict: APPROVED — no P0/P1/P2 findings. One local commit only; orchestrator handles push, PR and deployment. Production recovery remains dependent on deployment; no claim of live recovery is made here.
