# FRA-206 — linked Québec listening

Two human recordings by **DenisdeShawi**, from Shawinigan, Québec:

| Transcript | Individual licence evidence |
| --- | --- |
| bonjour | [Commons file](https://commons.wikimedia.org/wiki/File:LL-Q150_(fra)-DenisdeShawi-bonjour.wav) |
| bonsoir | [Commons file](https://commons.wikimedia.org/wiki/File:LL-Q150_(fra)-DenisdeShawi-bonsoir.wav) |

Both file records identify the speaker and recorder and declare **CC BY-SA 4.0**.
[Speaker's own regional description](https://fr.wiktionary.org/wiki/Utilisateur:DenisdeShawi).
[Licence and commercial reuse terms](https://creativecommons.org/licenses/by-sa/4.0/).
Audio is unchanged; each single-word transcript is supplied under the same licence.
This is a starter pack of greetings, not coverage of every Québec phonetic feature.

## Generate and validate (no ingest)

```sh
node scripts/build-quebec-listening.mjs
node scripts/test-quebec-listening.mjs
```

The generator requests only Commons JSON metadata, checks each individual file's
licence and named human speaker, and runs the existing `validateBatch` pipeline,
including linked audio editorial checks. It fails closed if metadata is missing,
the licence changes, or verification fails. It never downloads audio.
Output: `content/batches/fra-206-quebec-listening.json` (gitignored).
Do not commit the batch. Do not ingest from this worktree. The orchestrator submits
it with a `content:write` key into `pending_review`; the DB becomes the source of
truth after ingest. No `auto_publish` flag is generated.

Every item carries `quebec`, `listening`, `dictation`, and `human-audio` tags.
`media[].url` becomes a `media_assets.url`; no audio bytes are stored in the repo,
API, or database. `metadata.linked_audio` records the exact audio URL, source page,
licence ID and URL, speaker and regional evidence URL, attribution, verification
date and method, and transcript licence. `instructions` also carries the credit.
The existing `listen_repeat` renderer supports listening and typed dictation;
transcripts are revealed after answering. No frontend code changes are needed.

## Editorial gate

The content batch validator requires per-file evidence for Québec-tagged audio.
The item approve/publish route rechecks evidence from the current stored revision,
media assets, and tags; failed verification returns 422 without a status change.
Reject remains available. Trusted auto-publication still runs batch validation.
The guard accepts only CC BY-SA 4.0, CC BY 4.0, or CC0 1.0 with matching licence
URLs, HTTPS audio, human speaker evidence, a named verifier, and attribution.
An evidence flag is an editorial attestation, not an independent legal check;
reviewers must inspect the linked file record before approving. The generator
verifies the actual Commons record and never treats the platform's default
licence as the individual recording licence. No TTS or NC weights are used.

FRA-203 / PR #152 is absent from this branch. Verify after integration that these
items appear under Québec and Both, and are excluded under France. Until then,
keep the batch in the review queue; do not publish it to an unfiltered deployment.

Speech quotas and recording handling are unchanged. Exemplar audio is fetched
directly by the browser from Wikimedia, never sent to Groq Whisper. Existing
learner speech handling remains in memory and discards recordings after
transcription; listen-repeat's spoken comparison already runs on-device.

```mermaid
flowchart LR
  C[Commons file licence metadata] --> G[Reproducible generator and batch validation]
  G --> J[Ignored batch JSON]
  J -->|Orchestrator with content:write| Q[Pending review: URLs and metadata only]
  Q -->|content:review plus licence guard| P[Published after FRA-203 integration]
  P --> B[Existing listen-repeat renderer]
  W[Wikimedia hosted human audio] -->|Direct browser playback| B
```

The new recipe and review guard need no new service, paid API, storage bucket,
model download, or dependency. Playback availability remains controlled by
Wikimedia; actual playback and audio quality require listening review before
publication. A failed metadata fetch produces no newly verified batch.
