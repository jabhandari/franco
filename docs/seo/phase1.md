# SEO Phase 1 — deployment handoff

Three source-linked comparison guides are built and locally verified; Samyak owns deployment and search-console work. Keep `https://franco-dsh.pages.dev` as the canonical origin.

## Samyak’s post-deployment checklist

- [ ] Record the deployed Git commit from Cloudflare Pages deployment details. Confirm it matches the orchestrator’s pushed commit; an older preview is only a snapshot.
- [ ] Curl the deployed commit’s immutable preview first, then the production origin after promotion. Check the hub and all three guides below return 200 with complete article text, one h1, unique title/description, the production canonical and the JSON-LD `@graph` (WebPage, Article, FAQPage, BreadcrumbList; CollectionPage on `/guides`) in raw HTML, with `<body>` inside the first 60 KB.
- [ ] Paste one guide URL into Google's [Rich Results Test](https://search.google.com/test/rich-results) and the [Schema Markup Validator](https://validator.schema.org/). Expect Article and Breadcrumb items; FAQ rich results are limited by Google to authoritative government and health sites, so FAQPage is for Bing and answer engines.
- [ ] Check `/sitemap.xml` contains `/`, `/guides` and all three guides, each guide with `<lastmod>`. Check `/llms.txt` returns 200 and lists every public route. Check `/robots.txt` still blocks only `/app`; unlisted public paths are allowed by default.
- [ ] Check `/app/login` returns 200 as the SPA, and `/guides/no-such-guide` and `/no-such-public-page` return 404. Compare the homepage with the Phase 0 artifact.
- [ ] Submit `https://franco-dsh.pages.dev/sitemap.xml` in Google Search Console and Bing Webmaster Tools for the existing property.
- [ ] Request indexing for `/guides` and the three guide URLs using Google URL Inspection and Bing URL Submission. Record submission dates and any reported crawl errors.
- [ ] Confirm inclusion is enabled in Google Search Console’s [Search generative AI control](https://support.google.com/webmasters/answer/16908024?hl=en). Record the property and setting/status. Check Bing’s applicable [AI preferences](https://www.bing.com/webmasters/help/new-ai-preferences-2t1cc16d) separately. Inclusion does not guarantee citation; preserve normal indexing and snippet eligibility.
- [ ] Inspect each page on mobile and desktop after deployment. Follow the table source links and related-guide navigation.
- [ ] Recheck official requirements when updating the review date, particularly TEF score columns, programme criteria and centre-specific fees.

```sh
# Run from this checkout with dependencies installed. BASE must serve the exact deployed commit.
BASE=https://franco-dsh.pages.dev
npx tsx scripts/verify-public-guides.ts "$BASE"
curl -fsS "$BASE/sitemap.xml"
curl -fsS "$BASE/llms.txt"
curl -fsS "$BASE/robots.txt"
```

Routes:

- `/guides` (hub, linked from the homepage's Prepare card)
- `/guides/tef-vs-tcf-vs-delf-vs-dalf`
- `/guides/tef-vs-tcf-canada`
- `/guides/clb-7-nclc-7`

## Editorial verification

The visible links beside paragraphs and tables are the claim-to-source map. The source review covers FEI formats, scoring, diploma validity and TCF fees; CCI TEF formats, calibrated scores, result validity and centre pricing; IRCC equivalencies, Express Entry/CRS/category criteria and citizenship; and Québec’s PSTQ evidence list. FEI’s direct page occasionally returned a bot block; its indexed official content and official candidate manuals supplied the facts. No unofficial preparation sites were used as evidence.

Important distinctions preserved:

- Express Entry uses TEF **Équivalence ancien score**. The separate **/699** table is labelled for tests after 10 December 2023 and sourced to IRCC’s PGWP page.
- NCLC 7 applies separately to abilities; it is not an average, guaranteed invitation or universal Québec/citizenship requirement.
- DELF/DALF diploma validity is lifelong; receiving programmes still determine acceptable evidence.
- The quoted DELF B2/DALF C1 prices are explicitly one French university’s listed fees, not national prices.
- English-language guides label French regional contexts as France (`fr-FR`) and Canada/Québec (`fr-CA`). They do not claim that a test variant exclusively tests one dialect.

No Search Console or Bing account actions, content imports, provider spending, custom-domain changes, pushes, PR creation or merges were performed by this task.
