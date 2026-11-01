# Exam accent/context variants (FRA-207)

Implemented: an opt-in selection contract on the existing adaptive session's
exam-practice stage. This is scaffolding for FRA-188–192, not a mock-exam engine.

## Request and response

Authenticated requests accept `examVariant=france|quebec|mixed`:

```http
GET /api/me/session-plan?section=B1&examVariant=quebec
Authorization: Bearer <existing learner session>
```

The same parameter works on `/api/me/session-plan/B1`. Invalid values (including
an empty value) return 400. Omitting it preserves the legacy exam-practice stage.
An explicit variant replaces only that stage with canonical published content.
Due reviews, new items, weak concepts, and drills retain their adaptive behavior;
they are **not** a regional mock exam. Clients must not describe the entire
adaptive queue as following the variant.

The response adds `examVariant`, `examVariantScope: "exam-practice"`,
`examPracticeCount`, and `scoreDisclaimer: "Practice-grade only; not an official
exam score."`. Regional entries have `item_kind: "content_item"` and
`queue_kind: "exam"`; use the existing content exercise renderer and attempt API.
No answer keys, metadata, or scores are added to entries by this feature.

## Authoring contract

Use the existing scoped content ingestion/review/publish pipeline. No data
operations were run for this ticket. Existing metadata supports these fields:

```json
{
  "practice_stage": "exam",
  "context_region": "quebec",
  "skill": "listening",
  "listening_accent": "quebec"
}
```

`context_region` is `france` or `quebec`. Listening selection currently supports `listen_repeat`, whose existing renderer
plays authored audio. It requires matching `listening_accent` and a stored audio
media asset. Items of type `listening` and multiple-choice items marked
`skill: "listening"` are excluded: their existing multiple-choice renderer has
no audio player. FRA-188–192 must integrate playback before enabling those items. Editorial
review must verify the actual accent; a tag cannot create an accent. No runtime
TTS, transcription, passage rewriting, or relabeling is performed.

Selection applies level, published status, region, accent/audio eligibility and
unattempted-item filters and exclusion of items already queued in adaptive stages **before** the six-item limit. Each region is ordered by
external ID then ID. Mixed interleaves the regional pools, taking up to six
items; an undersupplied region is filled by the other region. Empty pools stay
empty. There is no fallback to untagged content. Selecting Québec only reads
Québec candidates and does not modify France content or revisions.

```mermaid
flowchart LR
  Client[Authenticated session request + variant] --> Planner[Existing session planner]
  Planner --> Selection[Exam-practice regional selection]
  Selection --> Published[(Published content revisions + media)]
  Published --> Renderer[Existing content exercise renderer]
  Renderer --> Attempts[Existing attempts / speech / feedback APIs]
```

## FRA-188–192 handoff and limits

- Add the visible France / Québec / mixed control to the future mock-exam setup.
  No setup screen, timed engine, or mock score report exists in this branch.
- Reuse `loadExamVariant` for regional pool composition and `examRegionWhere`
  for the eligibility predicate; the future engine owns section quotas, attempt
  snapshots, exam identity, timing, and completion/report persistence.
- Extend the frontend's content-entry queue-kind union to include `exam` when
  integrating that setup screen; the current renderer dispatches by item kind.
- Preserve exam identity independently: TEF/TCF Canada tests standard French
  and maps to CLB; Québec is an accent/context preference, not an exam name.
  DELF/DALF can select France without creating another grading system.
- The future report must map to CEFR and CLB where applicable, clearly labelled
  practice-grade. There is no score report to map or verify yet.
- Keep existing Whisper/speech and FRA-124 feedback endpoints and governors.
  This selection code invokes neither provider. Speech defaults remain 30
  requests / 1800 seconds per user per day plus existing global Groq caps;
  no learner audio is saved by this feature. End-to-end provider behavior was
  not exercised, avoiding paid requests.
- Reviewed regional content/audio must be supplied through the existing pipeline.
  No populated regional pool or live database was available for verification.

## Integration reconciliation still owed

FRA-188 carries an extended `server/exam-variant.js`: `examRegionWhere` accepts
`listeningPlayback` to enable additional listening item types, and
`loadExamVariant` accepts a configurable limit instead of this scaffold's fixed
six items. This branch deliberately retains its smaller implementation. The
FRA-188–192 integration owner must reconcile those contracts with actual playback
support and section quotas; do not replace either version without that review.
Mock-exam variant controls, session persistence, timing, regional content review,
and practice-grade CEFR/CLB reporting remain integration work, not completed here.

## Validation

- `npm ci`: passed after lifting the sandbox restriction on esbuild execution.
- `npm run lint:ui`, `npm run typecheck`, `npm test`, `npm run build`: passed.
  Full tests required lifting the sandbox restriction on tsx's local IPC socket.
- Variant tests cover valid/invalid values, isolated regional reads, mixed and
  sparse pools, empty pools, media preservation, immutable source pools, and
  actual session-planner wiring with stubbed database boundaries.
- Self-review covered ticket scope, content scopes, existing renderer support,
  compatibility of requests without a variant, and speech/feedback isolation.
  No UI files changed; screenshots do not apply to this scaffolding change.
- Runtime was Node 24.22.1; the pinned Node 22.12.0/nvm was unavailable.
- Live SQL/API behavior, regional audio quality, and paid-provider end-to-end
  behavior remain unverified. Existing speech/feedback regression tests passed.
