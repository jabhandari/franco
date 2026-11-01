# Dialect variants (FRA-203)

One curriculum and one concept mastery model serve France, Québec and Both.
Existing metropolitan/untagged material is shared; it remains visible for all preferences.
An explicitly `france`-only or `quebec`-only item is regional and filtered accordingly.
`shared` takes precedence when an item also carries regional tags.

```mermaid
flowchart LR
  Signup[Signup picker] --> Email[Email signup]
  Signup --> Tab[Tab-bound Google handoff preference]
  Tab --> Exchange[Single-use code exchange]
  Email --> API
  Exchange --> API
  Settings[Profile picker] -->|Bearer profile update| API
  API -->|dialect_variant| Profile[(learner_profiles)]
  Batch[content.v1 batch: tags] -->|content:write| Pending[pending_review]
  Pending -->|content:review| Published[Published content + content_tags]
  Profile --> Filter[Shared + selected regional tags]
  Published --> Filter
  Filter --> Learn[Learn topic supplements]
  Filter --> Practice[Practice inventory / session queue]
  Learn --> Attempts[learning_attempts]
  Practice --> Attempts
  Attempts --> Mastery[Single learner_concept_mastery]
  Attempts --> Exposure[Variant exposure counts]
```

Apply `supabase/migrations/20261028000000_dialect_variants.sql` through the normal
migration process; API startup applies it idempotently as well. It seeds the three
tags, defaults existing learners to Both and classifies untagged existing items as
shared. It does not change publication status or curriculum progress.

Submit `tags: ["quebec"]`, `["france"]` or `["shared"]` in an existing content.v1
batch. Attach the existing concept slug via `concepts` for Learn supplements.
Items still enter pending_review and use the same scoped review/publish endpoints.
Ingest assigns shared when no dialect tag is supplied. Unclassified legacy items
also pass the filter. Regional material supplements the shared curriculum; no
second topic tree or mastery bar is created.

Published item lists, their totals/pagination and item-counts use the saved preference.
Learn loads supplements by concept; Practice uses its existing inventory endpoint.
Session due reviews, new items and weak-concept selection filter before LIMIT.
CEFR navigation and legacy exam/drill material remain shared. Reviewers using a
content:review key see all variants. Anonymous readers default to Both.
`GET /api/me/progress` returns `variant_exposure` counts derived from attempts;
items with multiple dialect tags contribute to each tag. Counts do not alter mastery.

No content import, publication, or remote database operation is required to test
this change locally. `scripts/test-dialects.mjs` runs SQL selection against an
in-memory SQLite fixture, including seeded-tag reuse and pagination.
