# FRA-282 slice 2: before/after pixel diff

The same 25 screens × light/dark × 1440/390 px (100 full-page captures) were taken before and after the prune, on local Postgres with seeded learners. They were compared with pixelmatch (threshold 0.1).

- **93 captures:** identical.
- **7 captures differ:** Placement and Question types, 76–791 px each. Both screens shuffle their answer options on every load. Two captures of the same, unchanged code differ by the same amount in the same regions (8/8 captures, 76–743 px), so this is shuffle noise and not a CSS change.

A first pass did find a real regression. The Progress heatmap legend lost its colours because `l${cell.level}` (Streak) was missed as a template prefix. The script was fixed, and `scripts/test-find-dead-css.mjs` now covers that case. The prune was then redone from the untouched stylesheet.

Limits: the local database has no published practice items. Practice questions and Session therefore render their empty states, and exercise-card CSS is exercised through Question types' built-in samples.
