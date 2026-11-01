Verdict: APPROVED

Self-review against the branch point (`HEAD` before the FRA-203 commit) and the supplied FRA-203 brief. No P0/P1 findings.

- Tags reuse content.v1 ingestion and content_tags; seeded slugs reuse their actual IDs. New unclassified items default to shared. The idempotent migration seeds tags and backfills existing unclassified content without changing publication status.
- Signup and Profile persist the preference on learner_profiles. Published lists, counts, pagination and every content-backed session queue stage use it. Learn supplements reuse existing concept associations; the curriculum, CEFR navigation and mastery remain shared. Legacy exam/drill material remains available.
- Scoped content writes/reviews are unchanged. Non-published reads still require content:review. Review-key reads include every dialect.
- FRA-21/FRA-16: the radio control owns its markup and styling in ui/, uses the barrel and exposes semantic props. Shared preference type lives in src/types.ts. No reused display helper was introduced outside the component library.

| Gate | Result |
| --- | --- |
| npm ci | PASS (retry with sandbox execution permission for esbuild) |
| npm run lint:ui | PASS |
| npm run typecheck | PASS |
| npm test | PASS, including pretest/posttest and dialect SQL regression tests (local IPC permission needed for tsx) |
| npm run build | PASS |
| git diff --check | PASS |

Checks ran under available Node 24.22.1; pinned Node 22.12.0 was unavailable. The dialect SQL test explicitly enables experimental SQLite for the pinned Node version.

Browser checks used local Vite with mocked API responses, not a remote learner account. Verified the Profile selection after save/reload, mobile width without horizontal overflow, and a Québec concept exercise beneath the shared Learn lesson. Inspected rendered light/dark screenshots. These checks do not establish real PostgreSQL persistence or migration execution; neither a live database nor production was modified. No content import/publication scripts ran.

Screenshots (fixture data):

| View | Before light / dark | After light / dark |
| --- | --- | --- |
| Signup | [light](screenshots/fra-203/before-signup-light.png) / [dark](screenshots/fra-203/before-signup-dark.png) | [light](screenshots/fra-203/after-signup-light.png) / [dark](screenshots/fra-203/after-signup-dark.png) |
| Profile | [light](screenshots/fra-203/before-profile-light.png) / [dark](screenshots/fra-203/before-profile-dark.png) | [light](screenshots/fra-203/after-profile-light.png) / [dark](screenshots/fra-203/after-profile-dark.png) |
| Learn supplement | [light](screenshots/fra-203/before-learn-light.png) / [dark](screenshots/fra-203/before-learn-dark.png) | [light](screenshots/fra-203/after-learn-light.png) / [dark](screenshots/fra-203/after-learn-dark.png) |

Mobile Profile: [light](screenshots/fra-203/after-profile-mobile-light.png) / [dark](screenshots/fra-203/after-profile-mobile-dark.png).

Changed files:

- Backend: server/dialects.js, server/index.js, server/database.js.
- Database: supabase/schema.sql, supabase/migrations/20261028000000_dialect_variants.sql.
- Frontend: src/types.ts, src/api/client.ts, src/main.tsx, src/styles.css, src/views/Auth.tsx, src/views/Profile.tsx, src/views/Learn.tsx, src/components/ui/DialectPicker.tsx, src/components/ui/index.ts.
- Tests: package.json, scripts/test-dialects.mjs, scripts/test-content-contract.mjs.
- Documentation/evidence: docs/content-api.openapi.yaml, docs/dialect-variants.md (architecture diagram), this review, and the 14 screenshots linked above.

PR creation is unavailable: existing GitHub CLI authentication is invalid. No login or authentication changes were attempted.
