# Authoring lesson practice (FRA-326)

Every lesson's scored steps (Quick check, Your turn, Read, Master it, the
writing task) used to be generated from one example sentence. They were thin
and often didn't match the textbook teaching. A topic can now carry
**authored practice** that replaces them, written from the lesson's textbook
block.

This guide is for anyone writing it: people and agents. Follow it exactly;
the build and the tests enforce the shape, and the AI reviewers and `/review`
check the French.

## Where it lives

One file per topic: `content/curriculum/practice/<topic_id>.json`, for
example `content/curriculum/practice/A1-07.json`. Then run:

```bash
node scripts/build-subtopic-lessons.mjs        # writes the lesson packs
node scripts/test-curriculum-practice.mjs     # checks every practice file
```

The build copies the practice into `A1a.lessons.json`, `A1b.lessons.json`
or `A2.lessons.json` and bumps the topic's version by one, so
`seed:concepts` re-queues it for review. Commit both the practice file and
the rebuilt lesson file. A topic file must cover **every** lesson of the
topic.

## Shape

```jsonc
{
  "common_mistakes": [                // 2–4, plain text (no * or **)
    { "wrong": "Je suis 25 ans.", "right": "J'ai 25 ans.", "why": "Age uses avoir in French." }
  ],
  "topic_quiz": {                     // the knowledge check for the whole topic
    "quick_check": [ /* 4–5 multiple choice, mixed across the topic's lessons */ ],
    "your_turn":   [ /* 3–5 typed answers */ ],
    "master_it":   [ /* 1–3 sentence builds */ ]
  },
  "lessons": {
    "A1-07-1": {
      "examples":    [ { "french": "…", "english": "…" } ],          // 1–3
      "quick_check": [                                              // 2–5
        { "prompt": "…", "choices": ["…", "…", "…"], "answer": 1, "why": "…" }
      ],
      "your_turn":   [                                              // 1–5
        { "prompt": "Write in French: …", "answers": ["…", "…"], "why": "…" }
      ],
      "master_it":   [                                              // 1–2
        { "prompt": "We eat at noon.", "answer": "Nous mangeons à midi.", "distractors": ["mange", "le"] }
      ],
      "reading": {
        "passage": "2–4 French sentences using the lesson's point.",
        "english": "Their translation.",
        "glosses": [ { "text": "word as it appears", "lemma": "dictionary form", "gloss": "meaning" } ]
      },
      "task": {
        "prompt": "A short real-life writing task.",
        "rubric": ["1–4 things a good answer does"],
        "model": "A model answer in French.",
        "model_translation": "Its translation."
      }
    }
  }
}
```

How each part reaches the learner:

| Field | Player step | Notes |
| --- | --- | --- |
| `examples` | See it in French | Short, natural sentences from the lesson. The first one must be unique across all lessons (`test-subtopic-lessons`) |
| `quick_check` | Quick check | Multiple choice; `answer` is the index of the right choice; `why` shows after answering |
| `your_turn` | Your turn | Typed; every accepted answer listed |
| `reading` | Read | Glossed passage, then the listening script |
| `master_it` | Master it | Word-bank build; tiles = the answer's words + `distractors` |
| `task` | The writing task at the end | Self-assessed against the rubric and model |
| `common_mistakes` | Watch out, in every lesson of the topic | Topic level |
| `topic_quiz` | Topic review, checkpoints and spaced review | Topic level; spans all its lessons |

## Rules for good practice

**Align with the teaching.** Read the lesson's textbook block first
(`content/curriculum/textbook/<topic_id>.json`). Every question tests
something the lesson teaches: its objectives, core concepts, worked example
or pitfalls. Never test a rule the lesson hasn't taught yet at this level.
Reuse its vocabulary and situations (Canadian settings, TEF tasks).

**Mix difficulty, in order.** Quick check moves from recognising to
choosing between close forms. Your turn asks the learner to produce. Master
it is the hardest single sentence of the lesson.

**Quick check**
- One clearly right answer; distractors are the real mistakes learners make
  (the lesson's pitfalls are the best source), never nonsense.
- 3 choices is the default; 2 is fine for a true/false-style contrast; 4 at most.
- Choices are similar in length and form, so the answer isn't given away.
- Vary which index is correct across a lesson.
- `why` names the rule in one sentence: "Avoir: age is something you *have* in French."

**Your turn**
- Prompts say exactly what to produce: "Write in French: …", "Make it
  negative: …", "Ask with est-ce que: …". One target per prompt.
- List **every** answer a correct learner could type: tu/vous variants,
  contractions, word-order options, with and without optional words. The
  grader ignores case, accents, spaces and punctuation, so don't list those
  variants; it then tells the learner when they only missed an accent.
- Avoid prompts with many valid answers (open questions belong in `task`).

**Master it**
- One complete sentence, 4–10 words, that uses the lesson's point.
- `distractors` are 1–4 tiles that tempt the typical mistake (the wrong
  article, the wrong auxiliary, a missing `ne`). A distractor may not
  repeat a word already in the answer (it would show as a second identical
  chip); a capital-letter variant such as `Mexicain` is fine.

**Reading**
- 2–4 sentences, natural French at the level, using the lesson's point at
  least twice. Gloss 2–5 words a learner at this level may not know; `text`
  must appear exactly in the passage.

**Task**
- A short real situation (a message, an email, a form, a reply), with a
  model that uses the lesson's point. Rubric points are checkable: "Uses
  vous with the landlord", not "Good French".

**Topic quiz**
- 4–5 multiple choice, 3–5 typed, 1–3 builds, spread across the topic's
  lessons, including at least one item that combines two lessons.

**Language**
- French: standard spelling and typography (space before `?` `!` `:` is
  fine but not required). Canadian context where natural (Montréal, Québec,
  dépanneur, courriel), standard grammar always.
- English: clear and plain. No markup in `common_mistakes`; elsewhere plain
  text is safest.

## Checks before a PR

```bash
node scripts/build-subtopic-lessons.mjs --check
node scripts/test-curriculum-practice.mjs
npm run lint:ui && npm run typecheck && npm test && npm run build
```

`npm test` also catches clashes with the rest of the content:

- **Repeated example** (`test-subtopic-lessons`): the first `examples` sentence
  is already another lesson's lead example. Pick a different sentence.
- **Duplicates dropped** (`test-varied-questions`): a Your turn answer matches
  a generated practice item word for word. Change the sentence slightly.

Read a lesson or two in the player (or the review studio) before opening the
PR. Content still goes through the AI reviewers and `/review` after
`seed:concepts`; nothing reaches learners before approval.
