Verdict: FIX-THEN-MERGE

This is a local self-review against the Phase 2 brief and the repo code-review checklist. It was not posted externally. There is no P0. The two P1s are process gaps, not known defects: verification could not run in the authoring session.

## P1

- **Gates and preview acceptance not run.** The authoring runner refused `node`, `npm` and `npx`, so `lint:ui`, `typecheck`, `npm test`, `npm run build` and `scripts/verify-public-guides.ts` (curl against `vite preview`) have not been run on this commit. The code was reviewed statically:
  - TS 7 is in use, `tsconfig` covers only `src`, and `strict` is off.
  - The new tests' assertions were checked by hand against the content. This includes the 271-word DELF sample count and the 40–60-word quick answers: 52, 54 and 48 words.
  - **Fix:** the orchestrator runs all four gates and the preview check before opening the PR. Merge only once they are green.
- **No visual evidence.** The guides reuse Phase 1's verified layout and CSS unchanged. Three blocks are new: the sourced list, the sample task and the practice link.
  - **Fix:** capture light/dark and desktop/mobile screenshots of one guide, plus the sample and practice blocks. Attach them to the PR, not the repo.

## Checklist

- **Scope:** exactly the three named Tier 2 pages. There are no changes to robots, the homepage, `/app`, the server, the DB, dependencies, the lockfile or the domain. No ingest, no provider spend, no push, PR or merge.
- **Brief content rules:**
  - Each page has a 40–60-word answer first, question-shaped H2s, tables, a visible FAQ, a byline and a last-reviewed date.
  - Official outbound links sit beside every paragraph, list item, table and FAQ. Tests enforce this, and they reject citation hosts other than FEI, CCI, IRCC and Québec.
  - Each page links to `/app/practice` and to its sibling guides through the registry. There are no Phase 1 links.
  - Pages use quotes and numbers, not keyword stuffing. France, Québec and federal Canada are separated.
  - Samples are original Franco text, tagged `fr-FR` or `fr-CA` with `lang` on the French blocks.
- **Facts:** each claim maps to an official source in `evidence/phase2/source-verification.json`. Unverifiable facts are omitted and listed there.
  - One page attribution should be rechecked: TEF's 20-day retake wait and its 1–10 day results.
  - The independent claim audit agent was cut off by a usage limit before it reported. The cross-check is therefore the extraction agents' verbatim quotes plus the author's own reading of the TEF speaking PDF.
- **FRA-21/FRA-16:** intrinsic JSX lives only in `src/components/ui/GuidePage.tsx`. Its API takes guide data and has no `className`/`style` escape hatch. CSS is in `styles.css`, scoped to `.guide-*`. The dark-mode rule is paint-only (the link colour).
- **Types:** guide types are in `src/types.ts`, using `type` rather than `interface`. There is no `any`, `unknown` or `as`, and no non-null `!` in the new tests.
- **Presenters:** none are needed, as there is no reused display computation.
- **API/auth:** not touched.
- **Reconciliation with #188:** the shared new files are listed in the PR draft, with merge instructions.
