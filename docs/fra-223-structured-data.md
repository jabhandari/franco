# FRA-223 structured data

Only `welcome.html` is public. Its non-executable JSON-LD graph contains
Organization, WebSite, and Course; the auth-gated SPA receives no markup.
All entity URLs equal the canonical `https://franco-dsh.pages.dev/welcome`;
fragment identifiers distinguish the three entities without inventing pages.

| Claim | Visible source in `src/components/ui/LandingPage.tsx` |
| --- | --- |
| Organization and WebSite named franco | Header/footer brand and franco home link |
| Website publisher / course provider is franco | Branded landing page presenting its own learning offering |
| Course: French lessons and practice | Hero: “Build your French with lessons, everyday practice, and exam-style practice” |
| Lessons, vocabulary, grammar from A1 to C2 | “Build your foundations” feature paragraph |
| CEFR A1, A2, B1, B2, C1, C2 | CEFR levels strip, six visible level labels |
| DELF/DALF mock exam preparation | “Meet your next milestone” feature paragraph |
| Independent practice; no official exams, certification or guaranteed results | Explicit exam disclaimer under the same feature |
| Entity URLs | Brand home links resolve to /welcome; document canonical supplies deployed origin |

No ratings, reviews, official status, credentials awarded, prices, dates,
addresses, enrollment counts, or outcome guarantees are asserted.

`node scripts/test-structured-data.mjs [root]` uses Node JSON.parse and strict
assertions for a focused schema.org type/property/range contract, linked
Organization references, absolute canonical URLs, source claim parity, and
SPA exclusion. It invokes the FRA-222 metadata guard too. The contract covers
only the emitted properties; it is not a general JSON-LD/RDF validator.
Run against both the repository and built `dist` directory.
Vocabulary definitions: [Organization](https://schema.org/Organization),
[WebSite](https://schema.org/WebSite), [Course](https://schema.org/Course),
[educationalLevel](https://schema.org/educationalLevel).

Post-deploy acceptance remains owed: run https://validator.schema.org/ against
the deployed /welcome URL and require zero errors. Google Rich Results Test
was not run: this unmerged stack has no publicly reachable URL for this commit.
Schema.org validity does not imply Google rich-result eligibility.

Local results: `npm ci`, `npm run lint:ui`, `npm run typecheck`, `npm test`,
and `npm run build` passed on available Node 24.22.1 (pinned 22.12.0/nvm
unavailable). JSON.parse and the focused schema.org contract passed on source
and built HTML with zero errors. An additional optional vocabulary audit
(`node scripts/test-structured-data.mjs <root> <vocabulary.jsonld>`) passed on
both, checking class existence, property domains through class inheritance,
and value ranges against the official vocabulary downloaded from
https://schema.org/version/latest/schemaorg-current-https.jsonld.
The downloaded file is a temporary verification input, not a dependency.

Self-review used `.agents/skills/code-review/SKILL.md` against the FRA-222
branch point: nonvisual HTML metadata and validation only; no frontend JSX,
shared types, presenters, auth, API scopes, styles or dependencies changed.
No correctness findings. Screenshots are unnecessary for this nonvisual diff.
GitHub CLI's configured token is invalid; no authentication changes attempted,
no PR opened, no branch pushed. Intended PR base: `codex/fra-222-route-meta`.

FRA-218 regression: the existing Playwright/Chromium verification script passed
against the built site at local port 4183, with only its screenshot directory
redirected to a temporary worktree directory. /welcome returned 200 with
indexable content and JavaScript disabled in light/dark desktop/mobile states;
16 learner routes showed the login gate, signup worked, and no learner-data
requests occurred. A rendered landing screenshot was inspected. Cloudflare's
actual deployed rewrites remain unverified until deployment.
