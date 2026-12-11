# SEO Phase 1: add three source-linked French exam guides

Adds static comparison guides for **TEF / TCF / DELF / DALF**, **TEF Canada vs TCF Canada**, and **CLB 7 / NCLC 7**. Each page answers the question before its navigation, cites official sources beside claims, and includes tables, visible FAQs, a Franco byline and review date.

The existing public-route registry emits each page’s unique title, description, canonical and WebPage JSON-LD and adds it to the sitemap. The guides link to one another. No new service, dependency or rendering pipeline is introduced.

## Content decisions

- TEF **Express Entry previous-score equivalencies** and **post-10-December-2023 /699 scores** are separate, explicitly labelled tables.
- France, Québec, federal immigration and citizenship rules are distinguished. No universal “easiest test” claim or invented national fee.
- FEI, CCI, IRCC and Québec government sources support formats, scores, validity and programme claims. The only numerical fee example is attributed to Université Clermont Auvergne in France.
- No homepage, app-route, robots, domain, content-ingest or external-account changes. Domain remains `franco-dsh.pages.dev`.

## Verification

Verified locally with Node **22.12.0**:

| Gate | Result |
| --- | --- |
| `npm run lint:ui` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS, including pre/post checks and new guide regressions |
| `npm run build` | PASS, including postbuild checks for all four public routes |

Raw-HTML curl acceptance against the built Vite preview passes: full guide text/h1, unique metadata/canonicals/WebPage JSON-LD, sitemap, robots, SPA login 200 and unknown public 404s. All three paths returned 404 in the Phase 0 baseline.

Homepage output is byte-identical to a build of `bd891a9`:
`fdb9431f0dbef7ee96f8c3986ab8be5a9579acc2d2a77152039ab78024213a9d`.

Rendered checks cover all three views, desktop light/dark geometry and mobile overflow. Visual inspection caught and corrected inherited heading paint in light mode and low-contrast dark links. No import/ingest command ran; the suite’s content generators ran in check-only mode.

Dependency setup used `npm ci --onnxruntime-node-install-cuda=skip`: the optional GPU download returned 404, and GPU support is unnecessary here. Dependency manifests and lockfile are unchanged. The standard browser was already cached; no browser dependency was added to the project.

## Visual evidence

New routes had no prior guide UI. The before images show Phase 0's shared 404 document; raw requests to the new paths previously returned 404. Visual inspection covered each guide in light and dark desktop, the score/format tables, and 390px mobile (no page-level overflow; tables scroll inside their containers). It caught and corrected pale light-mode headings and low-contrast dark links.

Evidence screenshots are kept out of the repo (no binaries); the combined contact sheet is attached to this PR below. Screenshots are local built-output evidence; there is no deployed preview for this commit yet.

## Deployment handoff

Samyak’s [checklist](phase1.md) covers deployed-commit curl checks, sitemap submission, indexing requests and Search generative AI inclusion. The orchestrator pushes and opens the PR; a human merges.
