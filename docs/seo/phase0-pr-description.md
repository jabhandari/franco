Public pages become crawlable, new registered routes build to static HTML and the sitemap, and unknown public URLs return HTTP 404.

- Remove the blanket robots block; retain `/app` blocking and existing Allow entries for all crawlers.
- Generate HTML and sitemap from one public route registry. `/` is currently the only public content URL; future guides/tools get their own metadata and JSON-LD automatically.
- Preserve the homepage and `/app` CSR; add the root 404 document and disable Vite's implicit SPA fallback.
- Add route/metadata regression checks and [extension instructions, architecture and verification evidence](phase0.md).

Validation: all four gates exit 0 on Node 22.12.0. Curl against Wrangler Pages confirms robots, sitemap, homepage metadata parity with live, `/app/login` 200, and unknown public URLs 404. A separate temporary guide build proves static text, unique metadata/JSON-LD and sitemap inclusion; no stub ships.

Samyak's post-deployment checklist:

- [ ] Curl the exact deployed commit's robots, sitemap, homepage, new public routes and unknown routes.
- [ ] Submit `https://franco-dsh.pages.dev/sitemap.xml` in Google Search Console.
- [ ] Inspect public URLs, run live tests and request indexing; confirm canonical/crawl status.
- [ ] Confirm [Search generative AI inclusion](https://support.google.com/webmasters/answer/16908024) is enabled in Search Console.
- [ ] Submit/verify the site and sitemap in Bing Webmaster Tools; inspect URLs and request indexing.
- [ ] Recheck coverage after processing.

Account actions are pending with Samyak. No domain migration, llms.txt, speakable schema, content publishing or deployment is included.

Visual evidence (local files for the orchestrator to attach before requesting review):

- Before: `docs/evidence/seo-phase0/before-light.png`, `before-dark.png`.
- After: `docs/evidence/seo-phase0/404-light.png`, `404-dark.png`.
- Before captures render the curl-saved live unknown-URL response (homepage fallback), using local assets. After captures render the local Pages 404 response. The simple 404 document renders identically in both color schemes. Screenshots are ignored by git under the existing evidence policy.
