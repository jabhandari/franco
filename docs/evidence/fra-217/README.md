Verdict: APPROVED

Local diff review found no P0/P1 findings. PostgreSQL integration and production
confirmation remain unverified; CI must exercise the migration and real transactions.
No push, PR, merge, live content import, or database mutation was performed.

## Browser evidence

Screenshots use synthetic queue data in the local FRA-217 worktree shipped with
this evidence. They are not a deployment preview. Every final image was inspected
for spacing, alignment, contrast and overflow; dark text and tab contrast were
corrected after the first captures. Desktop is 1440px wide; mobile is 390px wide.
Native full-page captures preserve fixed phone navigation at its viewport position.

Screenshots are not committed in this repo (no binaries in repos). They live in
the PR description for this change and are regenerated locally by the browser
acceptance test below. States inspected: baseline inputs before the fix (light
and dark), Needs fixes final styles (desktop and mobile, light and dark),
revision editor and return reason, final selection, published override history,
visible API failure, and empty queue.

Before changing the inputs, Chrome accepted pointer focus and actual text entry.
Hit testing returned the input itself; values survived React renders. Baseline
input text was `rgb(31,40,48)` on a dark panel of `rgb(18,36,56)`, making the
entered values nearly invisible. The fields now use labeled input wrappers,
visible boundaries, focus rings, and theme-aware text (`rgb(255,253,248)` in dark
mode). No change to TextInput's event handling was necessary.

The browser acceptance test uses actual Chrome text insertion for reviewer,
evidence and key fields. It verifies stored/session name prefill, name-only actions,
shared force-publish evidence, successful name persistence, no override input, and no
horizontal document overflow, retained input values, visible/scrolled 409 errors
for Return, Force publish, Resubmit, normal publication and Take offline, and
published audit details. All API responses are intercepted; the test cannot
mutate production. Start Vite and a local Chrome remote-debugging endpoint, then:

```sh
EVIDENCE_DIR=docs/evidence/fra-217 npm run test:review-studio:browser
```

Defaults: app `http://127.0.0.1:5173`, CDP `http://127.0.0.1:9222`.
Override with `REVIEW_BASE_URL` / `REVIEW_CDP_URL` (localhost only).
The before images were captured separately from the baseline view and stylesheet.

## Checks and checklist

Commands ran without output pipes. Required gates used Node **22.12.0** installed
in `/tmp` because nvm was unavailable. `npm ci` completed under the environment's
Node 24 runtime before the pinned runtime was installed.

| Command | Final exit code |
| --- | --- |
| `npm ci` | 0 |
| `npm run lint:ui` | 0 |
| `npm run typecheck` | 0 |
| `node scripts/test-review-studio-actions.mjs` | 0 |
| `node scripts/test-question-duplicates.mjs` | 0 |
| `npm test` (including pretest/posttest) | 0 |
| `npm run build` (including postbuild) | 0 |
| `npm run test:review-studio:browser` | 0 |

The first sandboxed `npm ci` failed (exit 1: esbuild subprocess EPERM); rerunning
with subprocess permission passed. Browser-harness development failures were
fixed: DOM readiness serialization, scrollbar-aware overflow measurement and
Take offline's existing reviewer-prefixed note format. Final assertions all pass.

- Ticket criteria: explicit force override, stale-version refusal, structural
  and duplicate gates, all four revision paths, return reasons, fresh AI checks,
  visible action errors, and responsive styling covered.
- FRA-21/FRA-16: UI boundary lint passes. View composes barrel imports; className
  is used only on Box. Semantic controls own their visuals. Dark overrides are
  paint only; layout metrics are shared.
- TypeScript/presenters: modified view remains TSX; no assertions, any/unknown,
  duplicated shared shapes or repeated display helper were introduced.
- API scopes: new endpoints require `content:review`; scope-refusal tests pass.
  Shared key gating and the AI claims/creator/blindness loop are unchanged.
- Database: audit columns have an idempotent migration and schema-of-record
  update, wired into API startup. Return saves AI snapshots before cleanup;
  later overrides retain the original findings. Revision writes and audit/index
  changes share a transaction. Unit tests use SQL doubles, not PostgreSQL.
- Documentation: endpoint contract, per-kind revision instructions and the
  changed review flow diagram are included.

**Not run:** PostgreSQL integration, migration execution/advisors (no local
Postgres), and live-site confirmation (Chrome returned
`ERR_TUNNEL_CONNECTION_FAILED`). No production behavior is claimed as verified.
