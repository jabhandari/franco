# FRA-218 public landing

`/welcome` is the public marketing URL. Vite renders `LandingPage.tsx` into
`welcome.html` at build time. It contains complete HTML and CSS, with no app
JavaScript, session access, or API requests. Light/dark paint follows the system
preference; there is no second theme state implementation.

Cloudflare Pages evaluates the two `/welcome` rewrites before the existing SPA
catch-all. The root URL and existing app routes retain their current auth flow.
`/signup` selects the existing signup mode. No server auth or API scopes change.
FRA-219 through FRA-223 remain separate work.

```mermaid
flowchart LR
  Visitor --> Pages[Cloudflare Pages]
  Pages -->|/welcome or /welcome/| Static[Build-rendered welcome.html + CSS]
  Pages -->|App routes: existing SPA fallback| App[React auth gate]
  Static -->|Signup CTA| Signup[Existing signup screen]
  App -->|Valid session required| Learner[Learner workspace]
```

## Verification

Run `npm run build`, then `npm run preview -- --port 4173`. With Playwright
available in your verification environment:

```sh
node scripts/verify-public-landing.mjs
```

`PLAYWRIGHT_MODULE`, `CHROMIUM_PATH`, and `LANDING_BASE_URL` optionally select
existing verification tools and the preview. No package or paid service is needed
by the deployed landing page. The script checks 200 + content with JavaScript
disabled, screenshots in both system themes at 1440px and 390px, horizontal
overflow, signup mode, and unauthenticated learner-route gates. It asserts that
no learner-data API requests occur. Existing login screenshots document the
unchanged entry screen; the new public route has no prior visual state.

Screenshots are committed in `docs/screenshots/fra-218/` per the ticket's working
agreement; the question of storing image binaries in the repo remains open.

Local preview does not run Cloudflare's routing engine. Verify the deployed
`/welcome`, `/welcome/`, and an app deep link after deployment; the checked-in
`_redirects` explicitly preserves the SPA catch-all.

## Production routing lesson (2026-10-28 hotfix)

Do NOT add `/welcome /welcome.html 200` rewrites to `_redirects`. On
Cloudflare Pages that loops: Pages redirects `/welcome.html` to the clean
`/welcome`, and the rewrite sends `/welcome` back to `/welcome.html`
(50-redirect loop, verified live). Pages already serves `welcome.html`
for the clean `/welcome` URL natively — the same behaviour the Google
verification file showed (`/google….html` redirects to its clean URL and
serves the file). The vite-preview middleware for `/welcome/` stays:
local preview does not do Pages' native `.html` serving, so preview
still needs its rewrite.

## Google Search Console verification (do not remove)

The `https://franco-dsh.pages.dev/` URL-prefix property is verified two ways,
and both must stay in place even after verification succeeds:

- File: `public/google40822604564e2892.html` (exact Google-supplied bytes),
  served at `https://franco-dsh.pages.dev/google40822604564e2892.html`.
  `robots.txt` explicitly allows it, since the rest of the site is disallowed.
- Meta tag: `<meta name="google-site-verification" content="G_yWobjknIu1VKTLCma2B8BGGiY_tOPAP6Qz5JySf68" />`
  in `index.html` (the site homepage at `/`), in `<head>` before `<body>`.

Existing exception: `/race` and invitation URLs intentionally support guest
players before the learner auth gate. FRA-218 preserves that pre-existing flow;
it does not grant public access to learner pages or learner data.

Validation in this worktree: `npm ci`, `npm run lint:ui`, `npm run typecheck`,
`npm test`, and `npm run build` passed. HTTP fetch returned 200 and complete
marketing content without scripts or session state. Browser checks exercised
16 learner routes, signup, no learner requests, and four landing visual states.
Node 24.22.1 was available; the pinned Node 22.12.0 and nvm were unavailable.
GitHub CLI's configured token was invalid, so no PR or deployed preview was
created and no authentication changes were attempted.

Self-review followed `.agents/skills/code-review/SKILL.md`: checked the branch
point diff, ticket scope, FRA-21/FRA-16, types, unchanged API scopes and learner
auth gate, checks, and rendered screenshots. No new correctness findings.
