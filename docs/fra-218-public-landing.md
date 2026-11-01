# Public landing and FRA-225 migration

`/` is the only marketing front door. Vite build-renders `LandingPage.tsx`
into `index.html`, with inline CSS and JSON-LD data only: no executable scripts,
session access, app bundle, API requests, or external font requests.
`app.html` boots the React SPA at `/app` and `/app/*`.

The marketing page consumes the app's palette and semantic CSS tokens from
`src/styles.css`. A CSS system-preference fallback supplies the shared light
paint only when `data-theme` is absent. The SPA continues to use next-themes;
there is no second theme state or storage implementation. Layout is identical
in both themes. Learn/Practice/Play and product-preview copy are static HTML;
the old JavaScript tour and typewriter have been removed after checking usages.

```mermaid
flowchart LR
  Build[Vite + build-only sharp] -->|SVG to PNG| Share[og-image.png]
  Visitor --> Pages[Cloudflare Pages]
  Pages -->|/| Static[Build-rendered index.html + inline CSS]
  Pages -->|/app: native app.html| App[React auth gate]
  Pages -->|/app/*: scoped rewrite| App
  Pages -->|legacy URLs: 301| New[Canonical destination]
  Static -->|/app/signup or /app/login| App
  App -->|Bearer session| API[Existing Node API]
  API -->|Google callback: unchanged| Handoff[60-second single-use exchange code]
  Handoff -->|/app/login fragment| App
```

Guest races remain an intentional exception to the learner auth gate, now at
`/app/race` and `/app/race/<code>`. Learner-data auth and content API scopes are
unchanged. Google/password identity silos, tab-bound return state, and the
single-use 60-second exchange-code protocol are unchanged.

## Redirect table

`public/_redirects` is authoritative. Every listed legacy app/auth path also
has an explicit trailing-slash rule. All external redirects use **301**.

| Source | Destination |
| --- | --- |
| `/welcome`, `/welcome/`, `/welcome.html` | `/` |
| `/learn`, `/practice`, `/past-questions`, `/progress` | `/app` + original path |
| `/conversation`, `/review`, `/profile`, `/question-types` | `/app` + original path |
| `/puzzles`, `/stories`, `/race`, `/pronunciation-spike`, `/words` | `/app` + original path |
| `/placement`, `/session`, `/content` | `/app` + original path |
| `/signup`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email` | `/app` + original path |
| `/race/*` | `/app/race/:splat` |
| `/app/*` | `/app` (**200 rewrite**, last rule) |

`/app/content` retains the existing in-SPA compatibility conversion to
`/app/learn`, including `concept` → `topic` and supported query parameters.
Legacy email-token query strings and race invite codes must survive the Pages
redirect; verify this on the deployed preview as well as the bare URLs.

The old `/` app bookmark intentionally becomes marketing. It cannot also
redirect to `/app` without defeating the ticket's front-door requirement.

## Pages routing and the hotfix #168 lesson

Cloudflare [serves HTML at its clean path](https://developers.cloudflare.com/pages/configuration/serving-pages/):
`app.html` serves `/app`; `.html` requests receive native clean-path redirects.
Its [redirect rules](https://developers.cloudflare.com/pages/configuration/redirects/)
run before matching assets, and the first matching proxy rule applies.

Do not add `/app /app.html 200`. Like the old `/welcome /welcome.html 200`
rule, a rewrite on the file's own clean path risks a native-normalization loop.
There is no `/app` rewrite here. Only nested `/app/*` paths proxy to the clean `/app` URL, rather than to
`/app.html`; this avoids invoking native `.html` normalization at all. The
clean target `/app` terminates with native file serving. No welcome HTML
file or global `/*` rewrite remains. All required redirects fit `_redirects`.

Vite dev/preview do **not** interpret `_redirects`. Middleware maps `/app` and
nested app paths to `app.html` for local development and browser verification.
Those checks cannot establish production 301 status, query preservation,
native `.html` normalization, or absence of deployed redirect loops.

## SEO and Search Console

Canonical, OG URL, JSON-LD entity IDs/URLs and the sitemap's sole URL now use
`https://franco-dsh.pages.dev/`. The Course description still appears verbatim
in visible copy, including the independent-practice disclaimer and softened
"exam-style practice" wording. `app.html` has no JSON-LD and is `noindex`.

Robots denies all paths by default, explicitly denies `/app`, and allows only
`/$` plus the existing favicon, OG image, sitemap, robots and verification-file
exceptions. `Allow: /` must not be used: it would reopen every child path.

Google verification remains intact:

- `public/google40822604564e2892.html` keeps the exact original bytes.
- The verification meta tag remains in the homepage head, now marketing
  `index.html`. It is not in `app.html`.

Samyak: **no Search Console re-verification is required** while those proofs
remain intact. Re-submit/check `https://franco-dsh.pages.dev/sitemap.xml` (the
sitemap endpoint is unchanged; its single `<loc>` changed from `/welcome` to
`/`). Inspect the root canonical and the legacy welcome 301s after deployment.

## OAuth and email deployment notes

The registered Google callback has **not changed**:
`http://localhost:8787/api/auth/google/callback` locally, and the existing
configured API-origin `/api/auth/google/callback` in production. No Google
Cloud redirect registration change is required by this migration. The actual
production registration and provider round-trip cannot be inspected locally.

`googleReturn()` now always constructs `/app/login` on the trusted configured
frontend origin, including when `GOOGLE_FRONTEND_URL` still contains the old
root URL. Samyak should align that existing setting from
`https://franco-dsh.pages.dev/` →
`https://franco-dsh.pages.dev/app/login` (local example:
`http://localhost:5173/` → `http://localhost:5173/app/login`). This is a frontend
return setting, **not** Google's registered `redirect_uri`.

Verification/reset emails now link to `/app/verify-email` and
`/app/reset-password`. Google-aware reset emails link to `/app/login`.
CORS uses origins, not paths, so its configuration does not change.

## Share image without committed binaries

`public/og-image.png` has been replaced by the text-based SVG template in
`scripts/render-og-image.mjs`. Vite emits the regenerated **1200×630** PNG as
`dist/og-image.png`; dev middleware serves the same generated image. This
satisfies the no-binaries rule while preserving the required deployed URL.
`sharp` is an explicit build-only dependency (already present transitively via
Transformers); it does not ship in the SPA or require a service or payment.
The template reads the shared app palette and uses only the landing title and
static tagline. Regenerate a review artifact with
`node scripts/render-og-image.mjs /tmp/fra-225-og-image.png`.

## Verification commands

Use Node 22.12.0, then run the four mandatory gates. Build output is explicitly
covered by `node scripts/test-structured-data.mjs dist` and the postbuild
metadata guard. `npm test` includes router/history tests, redirect/robots/
sitemap contracts, verification-byte preservation, and actual email URL and
Google-return builders. No content pipeline/data operations are required.

After `npm run build` and `npm run preview -- --port 4173`:

```sh
node scripts/verify-public-landing.mjs
node scripts/verify-link-previews.mjs
node scripts/verify-frontdoor-auth.mjs
node scripts/verify-landing-performance.mjs verify
```

These use environment-supplied Playwright/Chromium, not app dependencies.
`PLAYWRIGHT_MODULE`, `CHROMIUM_PATH`, `LANDING_BASE_URL`, `SCREENSHOT_DIR`, and
`PERFORMANCE_DIR` are optional verification-tool selectors, not deployment
settings. Screenshots default to `/tmp`, respecting the no-binary-artifact rule.
If Chromium blocks loopback access, `PREVIEW_NODE_FETCH=1` fulfills local
preview requests through Node fetch. Rendering still uses the actual build;
this transport does not simulate Pages redirects or a live backend.

`verify-frontdoor-auth.mjs` mocks API responses to exercise signup/back,
forgot, verify, reset, password login/logout and Google exchange/fragment
scrubbing. These checks establish frontend plumbing, not real email delivery
or provider authentication. The FRA-219 verifier's `verify` mode checks the
current page's static delivery, requests limited to the preview and the exact
canonical first-party favicon, and overflow; historical
`before`/`after` comparison mode remains available for CSS-delivery work.
