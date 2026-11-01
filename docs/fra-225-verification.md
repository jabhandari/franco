Verdict: APPROVED

Local self-review of FRA-225 against branch point `d6646df` found no remaining
P0/P1 issues. Deployment-only checks below remain explicit handoff work.
No PR was created, pushed or merged.

## Checks

Node **22.12.0** was installed under `/tmp` because nvm was unavailable.
The final locked install passed with `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` for
this command only: the optional GPU archive download failed through the
session network, and these checks do not require CUDA. No deployment setting
was added. An earlier retry also exhausted the 512 MB `/tmp`; task caches were
removed and the successful install used a temporary workspace cache, since
removed. These environment failures did not change the lockfile resolution.

| Command / check | Result |
| --- | --- |
| `npm ci` with optional CUDA download skipped | PASS, 219 packages |
| `npm run lint:ui` | PASS |
| `npm run typecheck` | PASS |
| `npm test` including pretest/posttest | PASS |
| `npm run build` including postbuild | PASS |
| `test-structured-data.mjs dist` | PASS, root canonical and visible Course sentences; SPA excluded |
| `check-frontdoor-build.mjs dist` | PASS, static root, inline CSS, no executable scripts/JS/API/forms, SPA shell, 1200×630 PNG, verification bytes and redirect file |
| curl root, `/app/login`, `/app/learn?level=A1`, `/og-image.png` | PASS, response bodies byte-equal to final build artifacts |
| `verify-public-landing.mjs` | PASS, both themes/desktop/mobile, no overflow, 16 auth gates/signup, no learner requests |
| `verify-link-previews.mjs` | PASS, root metadata, exact local PNG/favicon bytes, app gates |
| `verify-frontdoor-auth.mjs` | PASS, both themes; mocked signup/back/forgot/verify/reset, token scrubbing on trailing-slash email links, login/logout, Google exchange and signed-in verification return to `/app` |
| `verify-landing-performance.mjs verify` | PASS, four visual states; no scripts/API/fonts, inline CSS, no overflow, auth gates |
| `git diff --check` | PASS |

The performance verifier permits the exact canonical first-party favicon URL:
its intentionally absolute production URL differs from the loopback preview.
It rejects other external page dependencies. No Lighthouse score comparison is
claimed for this redesign; historical FRA-219 comparison mode remains available.

Browser runs used environment-supplied Playwright/Chromium and
`PREVIEW_NODE_FETCH=1`: Chromium's loopback navigation was blocked, so Node
fetch fulfilled the same local HTTP responses. Rendering used the emitted
HTML/CSS/JS. This does not emulate Pages redirects or provider authentication.

## Visual handoff

Inspected the rendered homepage, login, mobile signup and generated share card.
Representative before/after files are outside git to respect the no-binaries
rule. Attach these when opening the PR:

| View | Before | After |
| --- | --- | --- |
| Marketing, light | `/tmp/fra-225-screenshots/before-marketing-light.png` | `/tmp/fra-225-screenshots/light-desktop.png` |
| Marketing, dark | `/tmp/fra-225-screenshots/before-marketing-dark.png` | `/tmp/fra-225-screenshots/dark-desktop.png` |
| Login, light | `/tmp/fra-225-screenshots/before-login-light.png` | `/tmp/fra-225-screenshots/login-light.png` |
| Login, dark | `/tmp/fra-225-screenshots/before-login-dark.png` | `/tmp/fra-225-screenshots/login-dark.png` |

Mobile marketing screenshots are `light-mobile.png` and `dark-mobile.png` in
the same directory; signup screenshots are `signup-light-mobile.png` and
`signup-dark-mobile.png`. The generated share card is also available at
`/tmp/fra-225-og-image.png`. Baseline screenshots came from an unchanged
`d6646df` archive built in `/tmp`, using the existing dependency installation.

## Review checklist

- Ticket criteria: static root + auth-only `/app`, full URL/SEO/email/race
  audit, legacy redirects, unaltered Google verification bytes and copy claims.
- FRA-21/FRA-16: UI boundary lint passes; native JSX stays in the library;
  caller styling uses only the permitted primitives. Static marketing remains
  build-rendered and does not import the interactive barrel.
- Types: `ViewId` is shared in `src/types.ts`; no added assertions, `any`,
  `unknown`, duplicated domain shapes or frontend JS files.
- Presenters: existing Learn URL helpers updated; no duplicated display logic.
- API scopes and learning/content data flows: unchanged. No schema changes or
  content import/publish/seed operations were run.
- Auth: password/Google identity silos, state binding and 60-second single-use
  codes remain intact; existing OAuth regression tests pass. Real provider
  interaction was not attempted.
- Theme: shared tokens; no app theme state/storage changes; dark overrides are
  paint only. Orphaned marketing/tour/typewriter/rail code and CSS were removed.
- Build: required PNG is generated from text-based SVG via a build-only
  dependency already present transitively. No binary assets were added to git.

## Samyak / deployment-only checks

See [the PR draft](fra-225-pr-body.md) and
[the migration table](fra-218-public-landing.md).

1. Verify the exact deployed commit's Pages redirect statuses, native clean
   serving, query/race-code preservation, retained app deep links and absence
   of loops. Local preview never executes `_redirects`.
2. Check real Google sign-in and existing external registration. The registered
   API callback URI does not change; no Google Cloud registration edit is
   required. Align existing `GOOGLE_FRONTEND_URL` from the root URL to
   `https://franco-dsh.pages.dev/app/login`; legacy root configuration is also
   handled safely by the server.
3. Check real verification/reset email delivery and links; browser regressions
   use API fixtures and unit tests cover URL builders.
4. Search Console: no re-verification needed with the preserved token/meta
   proof. Check/resubmit `/sitemap.xml`, whose sole URL is now `/`, and inspect
   root canonical selection and legacy `/welcome` 301s.
5. Attach the screenshot artifacts to the PR. No deployed preview or post-merge
   redirect/OAuth/Search Console behavior was verified from this workspace.

## Changed files by area

**Routing**

- `app.html`
- `src/main.tsx`
- `src/presenters/learn-route.presenter.ts`
- `src/routing.ts`
- `src/types.ts`
- `src/views/Race.tsx`
- `vite.config.ts`

**Auth**

- `src/components/ui/ProductTour.tsx`
- `src/components/ui/README.md`
- `src/components/ui/TypewriterText.tsx`
- `src/components/ui/WelcomeHighlights.tsx`
- `src/components/ui/index.ts`
- `src/views/Auth.tsx`

**Marketing/theme/build**

- `package-lock.json`
- `package.json`
- `public/og-image.png`
- `scripts/render-og-image.mjs`
- `src/components/ui/LandingPage.tsx`
- `src/styles.css`

**Redirects**

- `public/_redirects`

**SEO**

- `index.html`
- `public/robots.txt`
- `public/sitemap.xml`
- `scripts/check-public-meta.mjs`
- `welcome.html`

**Server**

- `.env.example`
- `server/auth-email.js`
- `server/google-auth.js`

**Docs**

- `docs/fra-218-public-landing.md`
- `docs/fra-225-pr-body.md`
- `docs/fra-225-verification.md`
- `docs/google-signin.md`

**Tests and verification**

- `scripts/check-frontdoor-build.mjs`
- `scripts/preview-browser.mjs`
- `scripts/repeat-landing-mobile.mjs`
- `scripts/test-auth-email-templates.mjs`
- `scripts/test-auth-email.mjs`
- `scripts/test-frontdoor.mjs`
- `scripts/test-google-auth.mjs`
- `scripts/test-public-meta.mjs`
- `scripts/test-routing.mjs`
- `scripts/test-structured-data.mjs`
- `scripts/verify-frontdoor-auth.mjs`
- `scripts/verify-landing-performance.mjs`
- `scripts/verify-link-previews.mjs`
- `scripts/verify-public-landing.mjs`
- `src/presenters/learn-cards.presenter.test.ts`
