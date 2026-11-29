# SEO Phase 0: crawlability foundation

Public pages are static HTML; `/app` remains the private client-rendered app.
The current public content inventory is `/` only. Legacy paths in
`public/_redirects` redirect to `/` or `/app/...`; verification files and assets
are not content pages. No domain migration or new content ships here.

## Build contract

- `public/robots.txt` permits all crawlers, including AI search, fetch and training
  bots; its only Disallow is `/app`. Existing Allow exceptions are retained.
- `scripts/public-routes.ts` is the public route registry. Vite renders every
  registered component to HTML and generates `sitemap.xml` from the same list.
  There is no manually maintained sitemap in `public/`.
- `/` keeps its existing template, full copy, optimized CSS, metadata and three
  JSON-LD entities. Other pages get escaped titles/descriptions, a canonical on
  the existing origin, and page-specific WebPage JSON-LD. Public HTML needs no JS.
- Unique paths, titles and descriptions are required. The postbuild metadata
  check also rejects duplicate canonicals; route checks require h1 and JSON-LD.
- `public/404.html` disables Cloudflare Pages' implicit homepage fallback.
  `/app/* /app 200` still serves the SPA. Vite uses `appType: 'mpa'` so unknown
  URLs also return 404 during local preview.

Cloudflare's [serving-pages contract](https://developers.cloudflare.com/pages/configuration/serving-pages/)
documents the root 404 behavior. Validate deployment routing with Pages/Wrangler,
not Vite alone: Vite does not interpret `_redirects`.

```mermaid
flowchart LR
  Registry[Public route registry] --> Vite[Vite build]
  Components[UI library components] --> Vite
  Template[Existing homepage template] --> Vite
  Vite --> HTML[Static public HTML and sitemap]
  HTML --> Pages[Cloudflare Pages]
  Static[robots.txt and 404.html] --> Pages
  SPA[app.html and app assets] --> Pages
  Pages --> Public[Public routes: static HTML]
  Pages --> Private[/app routes: client rendering]
  Pages --> Missing[Unknown public routes: HTTP 404]
```

## Adding a public route

1. Create a `.tsx` component, composing the UI barrel. Put native JSX only in
   `src/components/ui/`; styles belong in `src/styles.css`.
2. Import its component into `scripts/public-routes.ts` and add one entry with
   `path`, unique `title`, unique `description`, and `component`. For example,
   `/guides/delf-b2` becomes `dist/guides/delf-b2.html`, served at `/guides/delf-b2`.
   `/tools/...` and other clean public paths follow the same convention. Do not
   register private routes, assets, legacy redirect aliases, or duplicate URLs.
3. Run the four gates. No sitemap edit, HTML entry, client route or separate
   prerender command is needed. Build fails if required metadata is missing or
   duplicated. Use factual metadata matching the visible content.
4. Curl the new route from the Pages preview: confirm status 200, real text/h1,
   title, description, canonical and JSON-LD. Confirm its sitemap entry and curl
   an unknown sibling URL for 404. Add more specific schema only when justified
   by that future page's content and reviewed separately.

`test-public-routes.ts` exercises a temporary guide definition, metadata escaping,
JSON-LD, sitemap inclusion, duplicate rejection and private-path rejection. It
adds no indexable stub to production.

## Samyak's deployment checklist

- [ ] On the deployed commit, curl `/robots.txt`, `/sitemap.xml`, `/`, a newly
  registered route (when one exists), and an unknown URL. Check `/app/login`
  still serves the SPA and stays out of the sitemap.
- [ ] In Google Search Console, submit
  `https://franco-dsh.pages.dev/sitemap.xml` and check processing errors.
- [ ] Inspect the homepage and each new public URL; run the live URL test and
  request indexing. Check Google-selected canonical and crawl availability.
- [ ] Confirm Search generative AI inclusion is allowed: inspect current Google
  controls and ensure public pages have no `noindex`, `nosnippet`, or restrictive
  snippet controls. In Search Console, confirm the
  [Search generative AI control](https://support.google.com/webmasters/answer/16908024)
  includes the site in Search generative AI features.
- [ ] Submit/verify the site in Bing Webmaster Tools, submit the sitemap, inspect
  public URLs and request indexing where available.
- [ ] Recheck crawl/index coverage after processing. Indexing and AI citations
  are not guaranteed by submission.

These account actions require Samyak; they were not performed by Codex.

## Verified in this worktree

- Live baseline via curl: blanket `Disallow: /`, one sitemap URL, unknown URL
  HTTP 200. Homepage has text/headings, metadata and JSON-LD.
- Production build served by Wrangler Pages: `/robots.txt` has only
  `Disallow: /app`; `/sitemap.xml` has exactly the one existing content URL.
  `/seo-phase0-missing` and `/guides/missing` return 404; `/app/login` returns
  200 with the SPA root and executable app script.
- Curled homepage headings (h1/h2/h3), description, canonical and JSON-LD match
  the live baseline exactly; the homepage has no SPA root.
- Separate temporary fixture build: registering `/guides/phase0-proof` produced
  static guide HTML and a second sitemap URL. Curl confirmed h1/text, unique
  title/description/canonical and WebPage JSON-LD; unknown guide returned 404.
  The fixture reused the landing component solely to exercise the renderer;
  it is absent from the committed registry and production build.
- Node 22.12.0: `npm run lint:ui`, `npm run typecheck`, `npm test`, and
  `npm run build` each exited 0. Dependencies installed with
  `npm ci --onnxruntime-node-install-cuda=skip` because the optional CUDA binary
  download returned 404. No content import/publish commands ran.

Production deployment remains for the orchestrator. Repeat the curl checklist
on the exact deployed commit; these results describe local Pages emulation,
not a deployed change.
