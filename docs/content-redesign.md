# Content redesign

Linear project: Content Redesign (FRA-293 to FRA-298).

## Goal

Make a Learn lesson read like a good textbook chapter for TEF Canada
learners. Today a lesson is one `explanation` paragraph, examples and
questions. After this project, a lesson can also carry a `textbook`
block that teaches in a fixed order before the practice starts.

## The `textbook` block

Optional on every curriculum lesson (topic pack or subtopic lesson).
Lessons without it render exactly as before.

| Field | Shape | Shown as |
| --- | --- | --- |
| `objectives` | string[] (2–6) | "By the end of this lesson, you will be able to…" |
| `big_picture` | string | Why this matters, linked to what the learner knows |
| `core_concepts` | block[]: `paragraph`, `table`, `list` | The rules, with tables for forms |
| `worked_example` | `{ task, steps[], result?, note? }` | A numbered walk-through that shows why each step is taken |
| `pitfalls` | `{ headline, points[] }` | One highlighted trap plus smaller ones |
| `tef_link` | string | How the point shows up in the TEF Canada exam |
| `canadian_note` | string | Canadian and Québec usage |
| `listening_script` | `{ lines: { speaker?, text }[] }` | A short dialogue or announcement to listen to |
| `self_check` (optional) | `{ instructions?, items: { prompt, answer }[] }` (3–10) | "Check yourself" at the end of Learn, each answer hidden until opened |

Authoring: put blocks in `content/curriculum/textbook/<topic_id>.json`,
an object keyed by subtopic ID. `scripts/build-subtopic-lessons.mjs`
validates each block with `shared/textbook-contract.js` and copies it
into the subtopic lesson. The server's editorial gate runs the same
check before a pack can be approved or published.

## Where it shows (library v2 lesson player)

The redesign (#218) replaced the scrolling lesson page with the lesson
player: Learn · Quick check · Your turn · Read · Master it. A textbook
lesson keeps those steps and their scoring; only two steps change.

| Step | Without `textbook` | With `textbook` |
| --- | --- | --- |
| Learn | Outcome callout, The idea, See it in French | `LessonObjectives`, The big picture, Core concepts (`ConceptBlocks`), Worked example (`WorkedExample`), See it in French, Common pitfall (`WatchOut` with `points`), TEF Canada link and Canadian note (`Callout`) |
| Read | Glossed passage | Glossed passage, then Listen (`ListeningScript`) |

The layout lives in `src/components/TextbookLesson.tsx`, shared by the
player and the review studio. All of it uses v2 tokens only, so both themes
paint from the token table.

## Review: nothing reaches learners unreviewed

Textbook blocks ride inside the lesson pack, so they follow the lesson
review pipeline (`docs/content-review-pipeline.md`); there is no separate
publish path.

- **Versioning.** A pack with textbook blocks is one version above its plain
  version (3, or its level's enrichment version). `seed-concepts` only
  replaces rows with a lower version, as `generated`, so adding or editing a
  textbook sends the topic back to AI review 1. The review version hashes
  the whole `pack_json`, so any edit also voids earlier approvals.
- **AI reviewers** receive every block as `lesson.textbooks` (keyed by lesson
  ID) with the first question chunk, are told to check it, and may reject
  with a finding on `textbook:<lesson id>`. External reviewers get the same
  field from the queue and may submit the same finding IDs.
- **Final human review.** Each lesson card in `/review` has a "Textbook
  teaching" disclosure per block, rendered as learners will see it, with
  the listening transcript open.
- **Learners** only open published lessons (My path's publication check).

Inline text uses a tiny markup: `**bold**` and `*italic*`. Nothing else
is interpreted.

## Ticket order

Each ticket is one PR, stacked in this order:

1. FRA-293: this plan and the integration branch.
2. FRA-294: types and validation for the `textbook` block.
3. FRA-295: UI library components for the textbook sections.
4. FRA-296: the lesson page renders the `textbook` block.
5. FRA-297: the listening script with read-aloud.
6. FRA-298: pilot content for A2 Topic 10 (Prepositions & Directions).

## Branching

- `FRA-293/content-redesign` is the integration branch. Its PR targets
  `main`, and a human merges it.
- Every other ticket PR targets the integration branch. A ticket PR
  merges into it once the CodeRabbit and Codex reviews pass.

## Open questions

- Progress is keyed by subtopic IDs. The A1 and A2 course docs
  restructure some topics into more lessons than there are subtopics.
  The pilot topic maps 1:1, so it needs no ID change; the rest need a
  mapping decision before their content lands.
- The French and Québec usage notes need a native reviewer before the
  content is published through the review flow.
