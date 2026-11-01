# FRA-205 — Québec reading handoff

Six original fictional passages, three B1 and three B2, with three comprehension
questions per passage (18 content items). CEFR assignments are model proposals,
not human approvals. Text and questions are authored for Franco, released under
CC0-1.0; no third-party passages were copied or adapted. No audio or service added.

| Level | Passage | Focus |
| --- | --- | --- |
| B1 | Un plan B pour aller travailler | Montréal, STM, lunch, alternative route |
| B1 | Des bottes pour le premier hiver | Montréal, winter, tuque and bas in context |
| B1 | Une démarche à la bibliothèque | Sherbrooke, registration, community activity |
| B2 | Un horaire souple, mais pour qui ? | Montréal, work, competing constraints |
| B2 | Partager la ruelle en hiver | Québec city, winter, conditional compromise |
| B2 | Réparer ensemble au lieu de jeter | Montréal, community workshop, nuanced assessment |

B1 passages use chronological everyday situations and explicit information;
B2 passages require interpreting concessions, viewpoints and implications.
Questions include literal comprehension, contextual vocabulary and inference.
Each answer carries an exact supporting quote in metadata for editorial review.
Library procedures and workshop arrangements describe fictional situations,
not authoritative municipal policies or repair instructions.

## Reproduce and validate offline

```sh
node scripts/generate-quebec-reading.mjs
node scripts/generate-quebec-reading.mjs --check
```

`npm test` also runs `node scripts/generate-quebec-reading.mjs --check` through
the existing posttest chain, so recipe validation is a CI gate.

The first command writes `content/batches/fra205-quebec-reading.v1.json`.
The second validates the recipe without writing. Both run existing `validateBatch`
and editorial `provenanceErrors`, then check unique IDs/texts, passage length,
three questions per passage, distinct options, exact answer evidence, all choices
against the existing evaluator, Reading taxonomy membership and Québec tags.
The JSON is gitignored and must never be committed. The generator is the recipe;
the database becomes the source of truth after ingest.

## Existing renderer and review workflow

Items use the existing `multiple_choice` exercise type, which belongs to the
`lire`/Reading taxonomy. The API's adaptive queue exposes choices for this type;
`ExerciseCard` uses `MultipleChoice`, which displays `context` through the shared
`ReadingPassage`. This is also the renderer used for `reading` exercises. No new
renderer is needed. `LanguageTools` handles taps and selections on that ordinary
passage text through its existing document listeners. Each question repeats its
passage context so it remains independently answerable in practice queues.

The batch sets `auto_publish: false`. The orchestrator must ingest with a
`content:write` key, then use the existing scoped review queue for editorial
review and publication. This task performs no ingest, approval or publication.
Before publishing, a human should review French, CEFR fit, distractors and rights.
Generated metadata is explicitly marked `generated`, never human-reviewed.

Every item has `quebec`, `reading`, topic and `fra-205` tags. No France content is
modified. FRA-203 / PR #152's Québec / Both filter is absent from this branch;
verify inclusion under Québec and Both, and exclusion under France at integration.
After ingest, verify a correct and incorrect answer and tap/highlight-to-define
on a B1 and B2 passage in the running app. Runtime behavior cannot be confirmed
from the offline batch alone.
