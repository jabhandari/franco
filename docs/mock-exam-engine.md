# Mock exam sessions — FRA-188

Authenticated French-only mock sessions live at `/mock-exam`. This ticket
stores attempts and responses; it produces no grade, score report, generated
content, transcription, or synthesized exemplar audio. All results are practice
only. Existing authentication is unchanged.

```mermaid
flowchart LR
  UI[French exam screen] -->|Bearer token| API[Owner-scoped exam API]
  API -->|row lock and database clock| Sessions[(exam_sessions)]
  API -->|validated microphone chunks| Recordings[(exam_recordings)]
  Published[(Published revisions and audio assets)] --> Variant[FRA-207 regional selection]
  Variant -->|immutable attempt snapshot| Sessions
  Sessions -->|deadline and current section only| UI
  Published -->|existing AudioPlayer, French controls| UI
```

## Timing and transitions

Minutes, in order CO / CE / PE / oral preparation / PO:

| Level | CO | CE | PE | Preparation | PO |
| --- | ---: | ---: | ---: | ---: | ---: |
| A1 | 20 | 30 | 30 | 10 | 7 |
| A2 | 25 | 30 | 45 | 10 | 8 |
| B1 | 25 | 45 | 45 | 10 | 15 |
| B2 | 30 | 60 | 60 | 30 | 20 |
| C1 | 40 | 50 | 150 | 60 | 30 |
| C2 | 30 | 90 | 210 | 60 | 30 |

The brief's CO/CE/PE values are preserved verbatim. The omitted oral values
use the maximum duration in the published regulations (A1 7, A2 8, B1 15,
C2 30, with preparation 10/10/10/60).
Source: [DELF/DALF regulations, annex 1](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000042384580/2026-04-04).

**Specification conflict requiring human confirmation:** official DALF C2
has combined oral comprehension/production and combined written
comprehension/production, rather than the brief's independent CO30/CE90/PE210.
This implementation preserves the brief's independent sections; it must not be
claimed to reproduce the official C2 structure until this is resolved.

`ready → active → between_sections → active … → completed`.
Starting uses PostgreSQL `clock_timestamp()` after acquiring the attempt's
row lock. Neither browser time nor request payloads determine the deadline.
Polling and mutations lazily apply expiry, including on rejected late writes.
There is no background worker requirement. A lost connection **does not pause
the active clock**. Later sections wait at a start boundary; they do not run
unattended. This is the implemented interpretation of between-section pauses.
Each section, including preparation, can be submitted early with its explicit
finish button. Preparation and speaking never share a deadline. There is no backwards navigation.
B1 preparation reveals only the third oral task. Oral tasks run in order;
`next-task` advances permanently without resetting the section deadline.
Recordings are accepted only for the current oral task.

## Content handoff (FRA-191)

No content publishing or generation scripts were run. A missing/incomplete
published pool returns a French 409 instead of substituting practice drills.
Use the existing scoped ingestion/review/publish flow. In addition to FRA-207's
`practice_stage: exam`, `context_region`, and matching `listening_accent`, each
published revision needs:

- `exam_paper`: stable subject ID shared by all section slots and regional versions.
  Creation snapshots one paper; it never combines unrelated papers.
- `exam_family`: `DELF` for A1–B2, `DALF` for C1–C2.
- `exam_section`: `CO`, `CE`, `PE`, or `PO`.
- `exam_language: fr`, `exam_reviewed: true`: editorial attestation covering
  prompt, instructions, context, choice labels, and linked audio. Language
  detection by regex is deliberately avoided; the publishing review owns this.
- `exam_order`: consecutive question/production-task slot, starting at 1.
- `exam_count`: total slots in the complete section; consistent on every slot.
- `exam_task` for production slots, in this exact order:

| Level | PE task keys | PO task keys |
| --- | --- | --- |
| A1 | informations, message | entretien, questions, dialogue |
| A2 | recit, message | entretien, monologue, dialogue |
| B1 | opinion | entretien, interaction, opinion |
| B2 | argumentation | expose, debat |
| C1 | synthese, essai | expose, entretien |
| C2 | texte | compte_rendu, point_de_vue, debat |

Comprehension task/document counts vary by paper version. Editorial review
must validate the selected version's structure, slot count, recordings, and
instructions. Each slot supports a prompt/context/instructions, choices
`{id,text}` (also `{key,label}`), or free text. Production oral slots record
audio. Future grading consumes stored responses/chunks separately.

The original FRA-207 helper is reused. Its default remains six adaptive
items. The engine requests up to 100 slots and opts into audio-backed listening
selection because this renderer supports playback. Mixed alternates France
and Québec preference by slot and fills missing slots from the other region.
It never duplicates a slot or falls back to unclassified content. Authors must
review regional versions as interchangeable slots of the same paper structure.
Identity remains DELF/DALF regardless of accent/context; nothing relabels a
Canada exam or changes CLB mappings.

Only published revisions are snapshotted; answer keys, evaluator payloads,
transcripts and explanations are excluded. Future tasks are withheld from API
responses until their section starts. Audio uses stored media URLs directly,
with French playback controls and at most two server-authorized starts per
media URL per attempt. These URLs remain existing public media assets; this is
practice timing enforcement, not a secure proctoring/anti-download system.

## Persistence and limits

Text autosaves after 750 ms, with serialized writes and an explicit retry
button. Drafts also remain in sessionStorage for the current tab; server-saved
answers survive browser/device changes. Unsubmitted drafts cannot be
retroactively saved after expiry. Finishing waits for text writes and refuses
if a write failed. GET `latest` restores the most recent unfinished attempt.

Microphone capture sends five-second chunks directly to the authenticated
exam API, with idempotent chunk IDs. No speech/AI provider is invoked. The API
accepts at most 1 MB base64 per chunk and 30 MiB of audio per attempt. Each
chunk must arrive while PO is active. Unsent chunks are cached in IndexedDB before upload; the French retry button
resends them with the same IDs while PO remains active, including after reload.
Finishing refuses while cached chunks remain. Stopping waits for outstanding uploads
before the finish button is enabled. The final fraction of a chunk can be lost
on abrupt disconnect/expiry; previously received chunks remain stored.
Recording chunks are private under RLS and only accessed by the server.

Apply `supabase/migrations/20261028000000_exam_sessions.sql` through the normal
deployment migration flow (also included in boot migration). No live database
migration was run in this worktree.

## Verification

`npm ci`, UI lint, typecheck, full tests and production build are required.
`node scripts/test-exam-sessions.mjs` checks timing/transition rules, owner
isolation, late writes, audio chunks, regional SQL, incomplete pools and answer
secrecy with an injected pool. It does not replace live PostgreSQL testing.

Screenshots in `docs/screenshots/fra-188/` use fixture API responses, not a
populated live exam bank. Navigation before/after comparisons are also included.
Pinned Node 22.12.0/nvm is unavailable; checks use the installed Node 24.22.1.

Final validation passed on Node 24.22.1: `npm ci`, `npm run lint:ui`,
`npm run typecheck`, `npm test` (including pretest/posttest), and `npm run build`.
The initial sandbox denied esbuild execution and tsx IPC; the successful runs
used the approved execution permission. Production build finished successfully.

`verify-mock-exam-ui.mjs` passed against local Vite with fixture API responses:
French setup/listening/writing/preparation/speaking/completion, both themes,
mobile, resume on reload, autosave failure/retry and fake-microphone chunks.
The test requires a separately installed Playwright; it adds no dependency:

```sh
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs \
CHROMIUM_EXECUTABLE=/path/to/chromium \
node scripts/verify-mock-exam-ui.mjs
```

Before/after practice-navigation screenshots use baseline `8b8f3ce` and the
implementation, in both themes. This new exam route has no previous screen.
Regional helpers were reused from FRA-207 branch commit `c0a05e7` and extended
with optional playback/limit parameters; their defaults remain compatible.

Live PostgreSQL transactions/migration, actual published regional papers,
audio accents, and browser support beyond Chromium remain unverified. No
provider calls, content data operations, live DB writes, new logins, upgrades,
purchases, or paid services were used. GitHub CLI's configured token is invalid;
no PR or push was attempted and authentication was left unchanged.

## Changed files

- Engine/API: `server/exam-rules.js`, `server/exam-sessions.js`,
  `server/exam-variant.js`, `server/index.js`, `server/database.js`.
- Storage: `supabase/migrations/20261028000000_exam_sessions.sql`,
  `supabase/schema.sql`.
- UI and recording persistence: `src/views/MockExam.tsx`,
  `src/components/ui/ExamRecorder.tsx`, `src/components/ui/AudioPlayer.tsx`,
  `src/components/ui/index.ts`, `src/api/exam-recordings.ts`.
- Routing/types/title: `src/main.tsx`, `src/types.ts`, `index.html`.
- Checks: `scripts/test-exam-sessions.mjs`,
  `scripts/verify-mock-exam-ui.mjs`, `package.json`.
- Contract/review/evidence: `docs/content-api.openapi.yaml`,
  `docs/mock-exam-engine.md`, `docs/fra-188-review.md`,
  `docs/screenshots/fra-188/*.png`.
