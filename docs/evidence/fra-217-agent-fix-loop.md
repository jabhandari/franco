Verdict: APPROVED

Local diff reviewed against `bdba2cc` (PR #174), not current main. No remaining
P0/P1 findings. PostgreSQL integration remains a CI gate; this verdict does not
claim that migration execution or production behavior was verified.

Implemented revision/assessment proposals, shared revision validation/write path,
human accept/reject actions, read-only field diffs, complete finding assessments,
proposal audit, and fixer exclusion from claims, verdicts and paginated queues.
Assessments recommend the existing Force publish action; they have no revision
to send to AI review. Existing creator checks and two-stage/Groq logic are intact.

## Checks

Commands ran without output pipes. Required checks used Node **22.12.0** from
`/tmp/franco-node/node_modules/node/bin`; nvm is unavailable here.

| Command | Final exit code |
| --- | --- |
| `npm ci --no-audit --no-fund` | 0 |
| `npm run lint:ui` | 0 |
| `npm run typecheck` | 0 |
| `node scripts/test-agent-fix-loop.mjs` | 0 |
| `node scripts/test-review-studio-actions.mjs` | 0 |
| `node scripts/test-question-duplicates.mjs` | 0 |
| `node scripts/test-ai-reviewer.mjs` | 0 |
| `npm run build` (including postbuild) | 0 |
| `npm test` (including pretest/posttest) | 0 |
| `node scripts/test-review-studio-browser.mjs` | 0 |
| `git diff --check` | 0 |

The first sandboxed dependency installation failed (exit 1, esbuild subprocess
EPERM); permitted installation succeeded. Browser cold startup initially exceeded
the five-second harness timeout (exit 1); the harness now allows fifteen seconds,
and both baseline and expanded proposal checks passed. OpenAPI YAML parsing
also passed; one existing unquoted `days[]` description required quoting.

**Not run locally:** PostgreSQL integration, migration execution, and database
advisors. The existing CI `Content review integration` job now tests concurrent
proposals, JSONB roundtrips, rejected re-proposals, immutable revision writes,
fixer exclusions, and the persisted lesson hash. The new database-free test is
wired into `npm test`; its SQL doubles also cover transaction rollback, all four
kinds, per-kind validation, audit, fresh AI state, findings from return snapshots,
identity/scopes, and server-generated diffs.

## Visual evidence

Inspected the actual rendered ReviewQueue using local Vite and Chrome with
synthetic intercepted API responses. No production requests or writes. Desktop
1440px and mobile 390px; light/dark proposal cards have readable findings,
read-only before/after fields, wrapping restart buttons and no document overflow.
Assessments show disputed reasons and the publication recommendation instead of
an editor or accept button. Browser assertions cover all seven action errors,
proposal IDs on accept/reject, successful acceptance refresh, and audit labels.

Images remain outside the repo, following the existing evidence convention:

- Baseline: `/tmp/franco-fix-evidence/before/desktop-light.png`,
  `/tmp/franco-fix-evidence/before/desktop-dark.png`.
- Revisions: `/tmp/franco-fix-evidence/after/proposal-desktop-light.png`,
  `/tmp/franco-fix-evidence/after/proposal-desktop-dark.png`.
- Mobile: `/tmp/franco-fix-evidence/after/proposal-mobile-light.png`,
  `/tmp/franco-fix-evidence/after/proposal-mobile-dark.png`.
- Assessments: `/tmp/franco-fix-evidence/after/assessment-light.png`,
  `/tmp/franco-fix-evidence/after/assessment-dark.png`.

Reproduce after starting local Vite and Chrome with remote debugging on 9222:

```sh
EVIDENCE_DIR=/tmp/franco-fix-evidence/after node scripts/test-review-studio-browser.mjs
```

## Checklist

- Ticket criteria: proposals/assessments, assignment, complete finding coverage,
  unchanged/stale/duplicate rejection, accepted new versions, fresh AI stages,
  rejected retry prevention, all three fixer exclusions, diffs and audit covered.
- FRA-21/FRA-16: boundary lint passes; barrel imports, semantic controls, classes
  only on primitives, and shared base geometry for both themes.
- TypeScript/presenters: shared proposal/finding/diff types in `src/types.ts`;
  no assertions, any/unknown, new duplicate shapes or repeated display helper.
- API: proposals require `content:ai-review` and a recognized key identity;
  decisions require `content:review`. Creator checks remain unchanged.
- Database: idempotent CLI-generated migration, schema mirror and startup wiring;
  RLS without public policies; target and review locks, unique pending index,
  atomic question/index/proposal/audit writes. Accepted lesson provenance uses
  the persisted JSONB hash, not the agent's object key order.
- Docs: API proposal/diff shapes, orchestrator contract, exclusion rules and
  architecture flow included. Cron and periodic review-loop work remain outside
  this change. No live content pipeline operations were run.

One local commit only. Rebase onto main after #174 merges and before opening a
future PR; pushing, opening a PR and merging are not part of this deliverable.
