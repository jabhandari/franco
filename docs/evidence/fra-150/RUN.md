FRA-150 fixed: the Orchard fork sheet now takes its own height below the scenic map; all three route cards and the caption remain reachable by normal page scrolling.

- Branch: `FRA-150/expedition-fork-cutoff-fix`; baseline: `faa2347`.
- Scope: `ExpeditionMap.tsx`, two fork-sheet CSS rules, expedition regressions, this evidence directory.
- The sheet is a sibling after the scenic stage and before the caption. Its responsive margins replace absolute offsets. Empty conditional children are filtered only while a sheet is present, preventing the empty encounter’s negative margin from pulling the sheet over the map. Non-fork encounter/result rendering stays compatible.
- Route art dimensions, font sizes, labels, route/wager handlers, HUD, server rules and API remain unchanged.

Browser evidence

Read the supplied reference image first, then reproduced the unchanged production build in real Playwright Chromium before editing. API responses use explicit local fixtures because PostgreSQL is unavailable; these runs verify browser rendering and UI handlers, not database/API integration.

| View | Light before → after | Dark before → after |
| --- | --- | --- |
| Desktop 1536×960 | [before](before-1536-light.png) → [after](after-1536-light.png) | [before](before-1536-dark.png) → [after](after-1536-dark.png) |
| Mobile 390×960 | [before](before-390-light.png) → [after](after-390-light.png) | [before](before-390-dark.png) → [after](after-390-dark.png) |

Before measurements found 5 clipped descendants on desktop and 10 on mobile in each theme. Final measurements found zero clipping and zero horizontal overflow in all 22 cases: widths 360,390,520,521,768,800,801,1024,1280,1536,1600 × light/dark. Assertions require the sheet below the stage, the caption below the full sheet, three cards, preserved art height, complete route labels, and no empty fork encounter wrapper. Mobile full-trail expansion also passed in both themes.

Full-page mobile captures place fixed navigation across the exported document. The centered viewport captures [gentle trail](after-card-easy-390-dark.png), [high road](after-card-hard-390-dark.png), and [rest stop](after-card-camp-390-dark.png), with matching light captures, show each complete card clear of navigation. All before/after, expanded, centered-card and encounter/result screenshots were opened and inspected.

Fixture interactions passed for easy, hard, hard with wager, and camp: exact request bodies, question, correct-answer feedback, return to fork, end run and result. Server rule tests separately cover difficulty/rewards, lives, wagers, combos and provisions. [Baseline question](baseline-question-390-dark.png), [feedback](baseline-feedback-390-dark.png), [result](baseline-result-390-dark.png) were compared with their `after-*` counterparts from the final build. Baseline comparison resumed directly at the same question because the original clipped gentle card is unclickable.

Checks (actual exit codes, no output pipes)

| Command | Exit | Log |
| --- | --- | --- |
| `nvm use` | 127: nvm absent | recorded here; exact Node22.12.0 used for all final checks via temporary binary |
| `npm ci` | 0; 262 packages installed | terminal output recorded in session; no lockfile changes |
| `npm run lint:ui` | 0 | [log](lint-ui.log) |
| `npm run typecheck` | 0 | [log](typecheck.log) |
| `npm run build` including postbuild | 0 | [log](build-after.log) |
| `node scripts/test-expedition.mjs` | 0 | [log](expedition.log) |
| `npm test` including posttest | 0 | [log](npm-test.log) |
| browser before | 0 | [log](browser-before.log), [measurements](before-metrics.json) |
| browser final sweep/interactions | 0 | [log](browser-after.log), [measurements](after-metrics.json) |
| centered mobile cards | 0 | [log](browser-cards.log) |
| isolated baseline state captures | 0 | screenshots above |
| new regression against original baseline | 1, expected | [log](regression-baseline.log): fails “fork sheet follows stage in document flow” |
| `git diff --check` | 0 | no whitespace errors |

Initial test scaffolding assumed a TypeScript compiler API unavailable in TypeScript7; replaced it with actual rendered React markup. A browser assertion initially rejected 85.999px rounding; tolerance is 0.1px, with the existing 86px art unchanged. Visual inspection caught the empty encounter’s negative margin and prompted the sheet-only children guard plus regression coverage. Chromium later crashed as the 512MB temporary filesystem filled; removing this task’s duplicate Node installation resolved it. Final browser cases restart Chromium between viewports to bound resource use. No product failures remain in the final checks.

PostgreSQL integration remains a CI gate: `.github/workflows/ci.yml` supplies PostgreSQL17 and runs MCQ, Learn progress, race lifecycle and content review integrations. These were not run locally and are not claimed as passed. No content import, publishing, seeding, migrations or production data operations ran; npm posttest’s Québec command used its existing `--check` mode and wrote/ingested nothing.

Operational scope: no push, merge or PR. A second external queued FRA-150 process was detected after it reverted early edits; the parent paused it to restore one writer. Its unrelated `.gitignore` change is preserved unstaged and excluded from this commit. No paid API or model billing was used.
