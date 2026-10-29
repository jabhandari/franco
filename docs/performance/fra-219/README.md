# FRA-219 — measured CSS delivery improvement; CWV acceptance incomplete

The static `/welcome` page now embeds 9.7 KB of relevant CSS instead of fetching
259.44 KB of app CSS. HTML grows from 3.79 to 13.46 KB (gzip 1.60 to 4.41 KB).
No visitor JavaScript, fonts, images, tracking, analytics, or third-party
requests were added. The hero is HTML/CSS; its fonts are local system fonts.
There was no hero-image or web-font download to optimize and no app JS to defer.

**Do not mark the ticket's “all improved, no regressions” criterion complete.**
Desktop improved, but mobile timing is noisy and repeated mobile LCP does not
show a reliable improvement. CLS was already zero. INP is not measured by these
Lighthouse navigation audits; TBT below is a separate lab diagnostic, not INP.
A claim of improved field INP requires representative real-user interaction data.

## Results

All times are milliseconds. Raw reports are adjacent to this file.

| Run | Performance /100 | LCP | CLS | INP | TBT |
| --- | ---: | ---: | ---: | --- | ---: |
| Original base, mobile | 87 | 3021.4 | 0 | unavailable | 108.5 |
| After, mobile, idle repeat | 88 | 2548.7 | 0 | unavailable | 274.5 |
| Original base, desktop | 98 | 813.6 | 0 | unavailable | 28.5 |
| After, desktop | 99 | 630.5 | 0 | unavailable | 0 |
| Before repeat, mobile 1 | 77 | 2873.8 | 0 | unavailable | 510 |
| Before repeat, mobile 2 | 93 | 2284.0 | 0 | unavailable | 161 |
| After repeat, mobile 1 | 89 | 3011.8 | 0 | unavailable | 1 |
| After repeat, mobile 2 | 85 | 2960.5 | 0 | unavailable | 54 |
| After, mobile, concurrent checks (excluded) | 67 | 4269.0 | 0 | unavailable | 315 |

Across the three nonconcurrent mobile runs per version, per-metric medians are:
**score 87 → 88; LCP 2873.8 → 2960.5 ms; CLS 0 → 0; TBT 161 → 54 ms**.
Mobile median LCP regressed 86.7 ms (3%); this does not meet the no-regression
criterion. Host benchmark indices varied from 323 to 716.5 in these runs.
The concurrent after-run overlapped browser checks/tests and had index 248;
it is retained for transparency, not used in the medians. No further runs were
selected to seek a better score.

## Method and reproduction

The first mobile and desktop reports were captured from an unmodified production
build of base commit `6f0fb5a`, before implementation. Lighthouse 13.6.0 used
Chrome 153.0.0.0 at
`/home/hatch/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`.
The environment's `/opt/meta-chromium/chrome` failed with
`CHROME_INTERSTITIAL_ERROR`; the installed Playwright Chromium worked.

Build with `npm run build`, serve with `npm run preview -- --port 4173`, then:

```sh
CHROME_PATH=/path/to/chrome npx lighthouse http://127.0.0.1:4173/welcome \
  --chrome-flags='--headless --no-sandbox --disable-dev-shm-usage --no-proxy-server' \
  --only-categories=performance --output=json --output-path=report.json --quiet
```

Add `--preset=desktop` for desktop. Mobile uses Lighthouse's default simulated
mobile/network/CPU settings. Each CLI audit launches a new browser and clears
storage. This is a localhost production preview, not a Cloudflare deployment;
Vite preview does not model Cloudflare compression, caching, or network latency.
The reports retain the effective settings, user agents and benchmark indices.

The two additional mobile before repeats restore the original external CSS
delivery in the generated HTML at the same `/welcome` URL; the content and CSS
bytes are unchanged (content hash `B2pIylxE`). The paired after repeats restore
the inline subset. `scripts/repeat-landing-mobile.mjs` records that snapshot
recipe and restores optimized HTML in `finally`. It requires environment-supplied
`LIGHTHOUSE_MODULE`, `CHROME_LAUNCHER_MODULE` and `CHROMIUM_PATH`; no browser or
Lighthouse dependency is shipped in the app. The original as-is reports remain
separate from these reconstructed delivery repeats.

## Implementation and scope

`src/styles.css` remains the only stylesheet source. A build-only PostCSS helper
retains landing-prefixed selectors and global reset/element/token rules in
cascade order, including responsive and system-theme rules. Vite minifies and
inlines the subset only into `welcome.html`. App CSS retains its original bytes
and content hash; Vite changes its asset basename from `styles-` to `app-` when
it is no longer shared with the landing entry. No app source, routing, auth,
API, or data flow changes. PostCSS is an explicit dev dependency only.

```mermaid
flowchart LR
  Styles[src/styles.css] --> Vite[Vite app CSS build]
  Vite --> App[Existing full app CSS]
  Styles --> Subset[Build-only PostCSS landing subset]
  Subset --> Minify[Vite CSS minification]
  Minify --> Welcome[Static welcome.html with inline CSS]
```

## Validation and visual evidence

- `ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci`: PASS. Optional CUDA download
  disabled; the first sandbox install failed esbuild's executable check.
- `npm run lint:ui`: PASS.
- `npm run typecheck`: PASS.
- `npm test`: PASS, including the new CSS-extraction regression test. The first
  sandbox run was blocked by tsx IPC permissions; approved execution passed.
- `npm run build`: PASS.
- `git diff --check`: PASS.
- Browser verification: 200 + indexable content with JavaScript disabled;
  no scripts/API/third-party requests or horizontal overflow. Every computed
  non-custom style on all landing elements matches the original in light/dark
  at desktop 1440×1000 and mobile 390×844. The four before/after PNG pairs are
  byte-identical and were visually inspected.
- Existing 16 learner routes still display the login gate; `/signup` selects
  signup; no learner-data requests occur. Existing guest-race behavior is untouched.
- No content pipeline/data operations ran. No deployed preview or field CWV
  measurements are available. Node 24.22.1 was available; pinned Node 22.12.0
  and nvm were unavailable.

| State | Before | After |
| --- | --- | --- |
| Light desktop | [PNG](before-light-desktop.png) | [PNG](after-light-desktop.png) |
| Dark desktop | [PNG](before-dark-desktop.png) | [PNG](after-dark-desktop.png) |
| Light mobile | [PNG](before-light-mobile.png) | [PNG](after-light-mobile.png) |
| Dark mobile | [PNG](before-dark-mobile.png) | [PNG](after-dark-mobile.png) |

Reproduce browser verification with environment-provided Playwright:

```sh
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_PATH=/path/to/chrome \
  node scripts/verify-landing-performance.mjs before
# Change/rebuild to the optimized version, then:
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_PATH=/path/to/chrome \
  node scripts/verify-landing-performance.mjs after
```

Computed-style snapshots are temporary and ignored; screenshots/reports are
committed. Run `before` on the base build, not on the optimized build.

## Self-review and delivery

**Verdict: FIX-THEN-MERGE.** The `.agents/skills/code-review/SKILL.md` checklist
was applied against `6f0fb5a`, not main. P1: the literal ticket requirement is
unmet: mobile repeat median LCP is higher, CLS cannot improve below its zero
baseline, and no INP improvement has been demonstrated. All gates and visual,
boundary, type, auth and scope checks above passed. No app/API/presenter changes
require additional review. Resolve the metric acceptance before treating FRA-219
as complete.

Branch: `codex/fra-219-landing-performance`.
PR base must be `codex/fra-218-landing-page`. `gh auth status` reports an invalid
configured token; no login/auth changes, push, or PR creation were attempted.
The orchestrator can open the PR after assessing the metric limitation. No base
commits were rewritten and nothing was merged.
