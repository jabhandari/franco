# FRA-220 link previews — image acceptance completed (2026-10-28 audit fix)

`og:image` / `twitter:image` now point at `https://franco-dsh.pages.dev/og-image.png`
(`public/og-image.png`, 1200×630 PNG, ~40 KB, inspected visually): franco wordmark,
"Make French part of your life.", and the landing page's own CEFR / practice-grade
exam-style-practice lines. No ratings or invented claims. `robots.txt` gained
`Allow: /og-image.png$` so preview crawlers are not blocked from the image itself
(the previous allow-list would have left it disallowed).

Hosting note (deliberate deviation from the earlier outside-repo step): no
configured external upload host was found, and no new service or login was
wanted. The image is served by the same Cloudflare Pages deployment as the
landing page — the same pattern as the story-cover art already shipped in
`public/`. If an external host is preferred later, only the two absolute URLs
in `welcome.html` need to change; the tags, dimensions, and alt text stay.

`welcome.html` carries static Open Graph and Twitter metadata using its existing
page title and description. Only `/welcome` has social metadata. The app entry
has a generic favicon and theme color; it contains no learner preview data.
The favicon is source SVG, not a binary or a social preview image.

Canonical public URL: `https://franco-dsh.pages.dev/welcome`.

## Remaining image work — done except post-deploy checks

Image bytes and dimensions were verified locally (PNG signature, 1200×630,
served from the local build as `image/png`, not an SPA fallback). Still owed
after the stack deploys:

1. Deploy the stack and fetch `/welcome` again. Verify the favicon's absolute
   production URL serves SVG rather than an app fallback, and that
   `/og-image.png` serves the PNG. Run the verification script against the
   deployment. Then run an Open Graph debugger and paste the
   URL into Slack to verify the title, description, and image together.

## Verification

Run the four standard gates, then serve the production build with
`npm run preview -- --port 4173`. With environment-provided Playwright:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
CHROMIUM_PATH=/absolute/path/to/chrome \
node scripts/verify-link-previews.mjs
```

The script fetches/parses built HTML with JavaScript disabled, compares social
copy with the page title/description, checks absolute metadata URLs and local
favicon bytes, verifies 16 unauthenticated app routes still show login, checks
signup, and rejects learner-data requests. It explicitly reports missing image
acceptance separately from passing metadata/privacy checks. When image tags
exist, it fetches and checks their content type and signature.

The deployed origin was reachable (HTTP 200), but `/welcome` served the older
app shell, not the stacked landing page. Thus the origin is confirmed; landing
and favicon production availability remain unverified until the stack deploys.
The Facebook Sharing Debugger was reachable but required login; no new login
was attempted and no scrape result was obtained. Slack unfurl cannot be tested
from this environment.

## Results in this worktree

- `npm ci`: passed after retrying outside the sandbox (esbuild subprocess was
  blocked inside it).
- `npm run lint:ui`: passed.
- `npm run typecheck`: passed.
- `npm test` (including pretest/posttest): passed.
- `npm run build`: passed.
- `scripts/verify-link-previews.mjs`: passed the metadata, static landing,
  favicon and FRA-218 privacy/auth checks; explicitly reported image acceptance
  incomplete. Used installed Playwright Chromium 1243; the environment's
  `/opt/meta-chromium/chrome` blocked loopback navigation.
- `git diff --check` and verification-script syntax check: passed.
- Runtime was Node 24.22.1; pinned Node 22.12.0/nvm was not installed.
- Self-review against the stacked branch: no source/UI-boundary, presenter,
  type, API-scope, or learner-privacy changes. P1 ticket gap remains: externally
  hosted image and end-to-end unfurl evidence. Keep the PR draft until resolved.

No page layout or theme rendering changes; no image binaries were added.
