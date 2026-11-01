`/` now serves static marketing; `/app` serves the learner SPA with auth-only login/signup. Legacy welcome/app/auth bookmarks redirect permanently to the new paths.

- `index.html` is build-rendered marketing with inline CSS and root canonical/OG/JSON-LD; `app.html` is the private SPA entry.
- All view/auth, Learn, race-invite, email and Google frontend-return URLs use `/app`. FRA-57 identity silos and single-use 60-second codes are preserved.
- Marketing uses shared app palette/theme tokens, serif headings, pill CTAs and static Learn/Practice/Play preview copy. Orphaned auth-marketing components/CSS are removed.
- The required 1200×630 OG PNG is generated during build from text-based SVG using the already-transitive `sharp` renderer, now explicitly declared as build-only. No new binary is committed.

| Redirect source | Destination | Status |
| --- | --- | --- |
| `/welcome`, `/welcome/`, `/welcome.html` | `/` | 301 |
| Legacy app views and auth paths, including trailing slashes | `/app` + original path | 301 |
| `/race/*` | `/app/race/:splat` | 301 |
| `/app/*` | `/app` | 200 rewrite |

The complete path list and architecture diagram are in [the migration note](fra-218-public-landing.md). `/app` itself uses native `app.html` serving. The rewrite targets the clean `/app` URL to avoid the `.html` normalization hazard from hotfix #168. There is no global catch-all or exact `/app` rewrite; all required legacy redirects fit `_redirects`.

**Samyak / deployment checks**

- No Google Cloud callback registration change is required: the registered API `/api/auth/google/callback` URI stays unchanged. Actual deployed registration/provider sign-in is unverified locally.
- Align existing `GOOGLE_FRONTEND_URL`: `https://franco-dsh.pages.dev/` → `https://franco-dsh.pages.dev/app/login`. The server also normalizes legacy root settings safely. This is not Google's registered callback URI.
- Search Console re-verification is unnecessary: token bytes and homepage meta proof remain intact. Re-submit/check the unchanged `/sitemap.xml` endpoint, whose single canonical URL changed from `/welcome` to `/`; inspect root canonical selection.
- On the exact deployed commit, follow every 301 and test `/app`, `/app/learn?level=A1`, `/content?concept=french-basics`, `/reset-password?token=<test-token>`, and `/race/Ab12Cd34`. Check query/code preservation, auth modes, retained deep-link URLs and absence of redirect loops. Vite preview does not apply Pages `_redirects`.

Validation and screenshot handoff are recorded in `fra-225-verification.md`. Attach the `/tmp/fra-225-screenshots` evidence when opening the PR; screenshots are intentionally outside git. No PR creation, push or merge was attempted.
