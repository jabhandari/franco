# SEO Phase 2: first three Tier 2 per-exam, per-skill guides

Adds three static, source-linked guides: **DELF B2 writing**, **TEF Canada speaking** and **TCF Canada listening**. Each answers its question in 40–60 words before the navigation and has question-shaped H2s, score/format tables, a sourced list of common mistakes, an original sample task with a worked answer, a visible FAQ, a byline and last-reviewed date, and a link to the free practice (`/app/practice`).

## Scope

- **Exactly the first three Tier 2 pages** — the three examples named in the strategy report (action 2.1). The rest of the exam × skill grid is out of scope for this PR.
- Registered through the `publicGuides` registry in `scripts/public-routes.ts`: unique title, description, canonical and WebPage JSON-LD; the sitemap picks them up automatically. No changes to `robots.txt`, the homepage, `/app`, server, database, dependencies or the lockfile.

## Shared infrastructure with #188 (reconcile after it merges)

Branched from `main` (`c8ffbda`), which does not yet contain Phase 1. This branch therefore **adds the same new files as #188**, built to the same pattern:

- `src/components/ui/GuidePage.tsx` (+ barrel export), `src/content/public-guides.ts`, the guide types in `src/types.ts`, the `.guide-*` CSS block in `src/styles.css`, `scripts/verify-public-guides.ts`, and the guide checks in `scripts/test-public-routes.ts`.

Additions over Phase 1: `GuideSection` gains optional `list` (sourced bullet items) and `sample` (original task + worked answer, with a `GuideDialect` `lang` tag on the French text); `PublicGuide` gains a required `practice` link rendered as a conversion block. The Phase 1 CSS is copied unchanged and new rules are appended.

**After #188 merges:** rebase and keep one copy of the infrastructure plus both sets of guides — take this branch’s superset types and component, add a `practice` link to the three Phase 1 guides (or make the field optional), merge both guide arrays, and update the path list in `test-public-routes.ts`. Cross-links between Phase 1 and Phase 2 guides (for example DELF B2 → the exam comparison hub, TCF/TEF → `/guides/clb-7-nclc-7`) belong in that reconciliation; this branch deliberately does not link to Phase 1 paths.

## Content decisions

- Every claim is linked to the official FEI, CCI, IRCC or Québec page or PDF it comes from; the test suite rejects unsourced paragraphs and non-official citation hosts. Claim map: `docs/seo/evidence/phase2/source-verification.json`.
- Facts no official source states are left out (TEF speaking preparation time, fees, candidate counts per exam); see `docs/seo/phase2.md`.
- TEF: the /699 column and IRCC’s Express Entry “Équivalence ancien score” column are shown side by side and labelled. TCF: listening bands, the 100/101 A1 discrepancy in FEI’s manual, IRCC NCLC 4–10+, and TCF Québec’s shorter listening paper. DELF: 1 hour, 250 words minimum, five criteria × 5 points, the 124-word zero floor, 50/100 and 5/25.
- France vs Québec vs federal Canada are separated: PSTQ uses the Échelle québécoise, not NCLC; Express Entry accepts only TEF Canada and TCF Canada.
- Samples are original Franco text in the official formats, never official items: DELF in `fr-FR`; TEF and TCF in `fr-CA`, with a note that the variant is our choice, not a claim about the exams.

## Verification

| Gate | Result |
| --- | --- |
| `npm run lint:ui` | NOT RUN by the authoring session — see note |
| `npm run typecheck` | NOT RUN — see note |
| `npm test` | NOT RUN — see note |
| `npm run build` (+ postbuild route checks) | NOT RUN — see note |
| `tsx scripts/verify-public-guides.ts` against `vite preview` | NOT RUN — see note |

**Note:** the authoring runner allowed only git, curl and web fetches; `node`, `npm` and `npx` needed approval and were refused. So none of the gates, the build or the preview curl checks have run on this commit. The orchestrator must run all four gates and the preview acceptance (`npm run build && npx vite preview`, then `npx tsx scripts/verify-public-guides.ts http://127.0.0.1:4173 <baseline-index.html from a c8ffbda build>`) before this PR is opened, and replace this table with the real results.

## Visual evidence

Not captured: the authoring session could not run a build or a browser. The guides reuse Phase 1’s visually verified layout, plus three new blocks (sourced list, sample task, practice link) that need light/dark and desktop/mobile checks before review. Screenshots go in the PR, not the repo.

## Deployment handoff

Samyak’s [checklist](phase2.md) covers deployed-commit curl checks, sitemap submission, indexing requests and Search generative AI inclusion. The orchestrator pushes and opens the PR; a human merges.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
