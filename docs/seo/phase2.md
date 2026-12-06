# SEO Phase 2 — deployment handoff

Three Tier 2 per-exam, per-skill guides (the first three named in the strategy report, action 2.1) are built. Samyak owns deployment and search-console work. Keep `https://franco-dsh.pages.dev` as the canonical origin; no custom-domain change is part of this phase.

Routes:

- `/guides/delf-b2-writing`
- `/guides/tef-canada-speaking`
- `/guides/tcf-canada-listening`

## Samyak’s post-deployment checklist

- [ ] Record the deployed Git commit from the Cloudflare Pages deployment details and confirm it matches the pushed commit. An older preview is only a snapshot.
- [ ] Curl the deployed commit’s immutable preview first, then production after promotion. Each route returns 200 with the full article text, one h1, a unique title and description, the production canonical and WebPage JSON-LD in the raw HTML (no empty `<div id="root">` shell).
- [ ] `/sitemap.xml` lists `/` and the three guides (plus any Phase 1 guides if #188 merged first). `/robots.txt` still blocks only `/app`.
- [ ] `/app/login` returns 200 as the SPA; `/guides/no-such-guide` and `/no-such-public-page` return 404. The homepage matches the baseline build.
- [ ] Submit `https://franco-dsh.pages.dev/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
- [ ] Request indexing for the three URLs (Google URL Inspection, Bing URL Submission). Record dates and any crawl errors.
- [ ] Confirm the Search Console [Search generative AI control](https://support.google.com/webmasters/answer/16908024?hl=en) is set to include the property, and check Bing’s [AI preferences](https://www.bing.com/webmasters/help/new-ai-preferences-2t1cc16d). Inclusion does not guarantee citation.
- [ ] Open each page on mobile and desktop; follow the source links, the related-guide links and the “Start free practice in Franco” link (`/app/practice`).
- [ ] Re-check the official sources before changing the “last reviewed” date. Most volatile: TEF/TCF → NCLC tables (IRCC), the TEF Express Entry column rule, Québec PSTQ requirements, and FEI’s two DELF B2 formats.

```sh
# Run from this checkout with dependencies installed. BASE must serve the exact deployed commit.
BASE=https://franco-dsh.pages.dev
npx tsx scripts/verify-public-guides.ts "$BASE"
for p in /guides/delf-b2-writing /guides/tef-canada-speaking /guides/tcf-canada-listening; do
  curl -s -o /dev/null -w "%{http_code} $p\n" "$BASE$p"
done
curl -fsS "$BASE/sitemap.xml"
curl -fsS "$BASE/robots.txt"
```

## Editorial verification

Every claim was checked on 2026-12-06 against the official page or PDF it cites (France Éducation international, CCI Paris Île-de-France / Le français des affaires, IRCC, Gouvernement du Québec). The claim-to-source map is in `docs/seo/evidence/phase2/source-verification.json`; the visible links beside each paragraph, list item and table show it on the page.

Deliberately left out because no official source states them:

- TEF Canada speaking preparation time (the page says CCI does not state one).
- A remote/online TEF speaking option.
- A labelled “/450” name for the old TEF scale (only IRCC’s column values are given).
- Any score deduction for DELF B2 texts of 125–249 words (only the 124-word floor is published).
- Candidate counts for DELF/DALF or TCF alone, and country counts.
- Fees for any exam.

Distinctions preserved: TEF’s /699 column vs IRCC’s Express Entry “Équivalence ancien score” column; TCF Canada (39 q/35 min) vs TCF Québec (29 q/25 min); NCLC (federal) vs the Échelle québécoise (PSTQ); the TCF A1 lower bound (100 on FEI manual p. 23, 101 on p. 25 and Québec’s table). Sample tasks and worked answers are original Franco text in the official formats, tagged `fr-FR` (DELF) or `fr-CA` (TEF, TCF).

No Search Console or Bing actions, content imports, provider spending, custom-domain changes, pushes, PR creation or merges were performed by this task.
