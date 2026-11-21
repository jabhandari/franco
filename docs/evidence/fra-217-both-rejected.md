# FRA-217 both-rejected follow-up

Muse now fixes items rejected by both external agents by default. Single-reject
assignment and fixer exclusion on claim, verdict and AI queue are unchanged.

## PR #175 body correction for the orchestrator

PR #175 is merged. Its body still contains the superseded human-resolution
rule. Replace the deliberate-decision paragraph with:

> If both agents rejected a question, Muse fixes it by default. The fixed
> version follows the same human acceptance and fresh AI review pipeline.

In flow step 2, add: “If both agents rejected it, Muse fixes by default.”
The body was inspected but not edited: this follow-up is local-only.

## Validation

The added mock-pool case covers both agents rejecting with separate findings:
Codex receives 409 with the assigned-fixer error, Muse receives 201, and the
stored proposal identifies Muse. Existing tests cover fixer exclusion.

PostgreSQL integration remains a CI gate; no local PostgreSQL was used.

All required gates exited 0 using Node 22.12.0:

- `npm run lint:ui`
- `npm run typecheck`
- `node scripts/test-agent-fix-loop.mjs`
- `npm run build` (including postbuild)
- `npm test` (including pretest and posttest)

Dependencies were installed with `npm install`; no dependency files changed.
The full test suite needed execution outside the filesystem sandbox because
`tsx` opens an IPC socket. No content imports or publication operations ran.

Base: PR #175 was merged, so the branch was rebased onto `origin/main`
(`f15846e`) before implementation.
