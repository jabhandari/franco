# FRA-222 public metadata audit

No metadata gap found. `/welcome` is the only indexable public page;
`/welcome/` is an alias of the same `welcome.html` document.

| Field | Served value |
| --- | --- |
| Title | franco — Make French part of your life |
| Description | Learn French with franco: CEFR A1–C2 lessons, everyday practice, and practice-grade DELF and DALF exam-style practice. Create your free account. |
| Canonical | https://franco-dsh.pages.dev/welcome |

Surface checked: Vite HTML inputs, standalone HTML documents, `_redirects`,
`robots.txt`, `sitemap.xml`, and the app route/auth switch. Auth screens and
existing guest race/invitation flows use the excluded SPA document; they are
not indexable marketing pages. The default robots disallow remains intact.
No SPA metadata, fallback, auth, or crawler rules changed.

`npm test` runs `scripts/test-public-meta.mjs`: rejection fixtures plus an audit
of source HTML. `npm run build` runs `scripts/check-public-meta.mjs dist` through
`postbuild`, auditing the actual generated output. Both discover HTML files
recursively, excluding the root SPA `index.html` and generated/tool directories
when scanning source. A future standalone public HTML document is checked
without adding it to a hard-coded route list. Aliases of one file are counted
once, including physical file aliases resolved by `realpath`.

The guard requires one nonempty title, description, and absolute HTTP(S)
canonical per public document. Titles, descriptions, and canonicals must be
unique across documents; canonicals cannot contain query strings or fragments.
Title/description comparisons ignore case and repeated whitespace. This is a
metadata structural guard; descriptive quality remains a review responsibility.

## Validation

- `npm ci --cache .npm-cache`: passed with elevated execution after the
  sandbox blocked esbuild's install check.
- `npm run lint:ui`: passed.
- `npm run typecheck`: passed.
- `npm test`: passed, including guard fixtures and source audit. Elevated
  execution was needed for tsx's local IPC socket.
- `npm run build`: passed, including the postbuild guard on `dist` (one page).
- Local production preview: `/welcome` and `/welcome?ref=audit` returned 200
  and the exact metadata above, with a query-free canonical. `/welcome` served
  complete content with JavaScript disabled and no script tags.
- Browser regression: 16 learner routes showed `Welcome back`, no app shell,
  and no learner-data requests: `/`, `/learn`, `/practice`, `/progress`,
  `/profile`, `/session`, `/conversation`, `/past-questions`, `/review`,
  `/puzzles`, `/stories`, `/words`, `/placement`, `/question-types`, `/content`,
  `/pronunciation-spike`.

Vite preview does not implement Cloudflare `_redirects`: `/welcome/` serves
its SPA fallback locally. The unchanged rewrite explicitly maps this alias
and `/welcome` to `/welcome.html`. Deployed alias behavior was not verified.
Node 24.22.1 was available; pinned Node 22.12.0 and nvm were unavailable.
No content data operations ran. No visual changes or new screenshots.

Self-review: `Verdict: APPROVED`. Reviewed the own-change diff against the
FRA-221 branch point, ticket criteria, guard rejection fixtures and discovery,
UI/type/presenter boundaries, unchanged auth/API scopes and robots rules, and
all four checks. No P0/P1 findings.

GitHub CLI reported an invalid configured token. No authentication changes,
push, PR creation, merge, or paid service use was attempted.
