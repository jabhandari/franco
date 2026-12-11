# FRA-192 — practice score reports

**Live integration awaits FRA-188, FRA-189 and FRA-190. No engine or grader is
implemented here. No provider calls, calibration results or achieved levels are
invented.** The page is `/exam-reports`; Practice links to history.

## Handoff

After FRA-188 merges, replace its completed-exam placeholder with a link to
`/exam-reports?session=<id>`. This page POSTs the authenticated report endpoint,
then reloads history. Until then an absent `exam_sessions` table returns 503.
The history endpoint works independently of that engine table.

Contracts inspected from PR #157 (FRA-188) and #158 (FRA-189): engine JSONB
`state` has `{status,identity,variant,level,tasks:{CO,CE,PE,PO},answers}`;
writing returns `{criteria:[{id,label,score,max,weak,justification,quote}],
rubricVersion,calibration,practiceOnly,disclaimer,model,provider}`.
FRA-189 currently does **not** persist that grade payload. Its usage governor
records tokens/status only. It cannot supply historical grades yet.

`createExamReportService(read, {loadGrades})` is the server-only integration seam.
The default returns no grades. Once storage is agreed, wire an owner-scoped loader
returning a map keyed by stored task ID with the FRA-189 payload unchanged.
Missing, `status:'pending'`, and `status:'low_confidence'` suppress numeric scores,
including any numeric values in an uncertain payload. The latter statuses are
report adapter states, **not a claimed FRA-190 schema**. FRA-190's storage and
payload must be verified before implementing its loader. Do not accept browser
supplied grades, trigger grading on report reads, or bypass grader consent.

Comprehension uses the existing evaluator and explicit choice/exact/text
expectations. It examines historical revisions matching the engine's snapshotted
prompt, context, instructions and choices. If matching revisions disagree on the
answer payload or evaluation (including an answer-key-only edit), no score is
invented. A mismatch, absent reference or unsupported evaluator also shows a
missing score. FRA-188 does not pin revision IDs: a future pinned revision handoff
would remove this conservative ambiguity check. This relies on preserving the
existing immutable content-revision history. Existing persisted reports remain
readable, and only an explicit refresh POST recomputes them.

## Meaning of the scores

Scores retain each rubric's denominators; no normalization to an official /100,
pass threshold or CEFR band. Totals appear only when every task/criterion in a
section is graded. Partial and empty sections have no total. Individual writing
criteria may be uncalibrated and are labelled accordingly. Summing these rows
provides practice feedback only, including no official exceptional penalties.

CEFR can-do text is an original short teaching paraphrase of the
[Council of Europe self-assessment grid](https://www.coe.int/en/web/common-european-framework-reference-languages/table-2-cefr-3.3-common-reference-levels-self-assessment-grid)
([descriptor reference](https://europass.europa.eu/en/common-european-framework-reference-language-skills)).
It describes the **paper's target**, never an attained learner level. The rubrics
provide no calibrated score-to-CEFR cutoffs. TEF Canada/TCF Canada select the
CLB/NCLC mapping context, with an explicit unavailable conversion until a
validated exam-specific scale exists. Québec context never changes DELF to TCF.

Weakness uses the upstream rubric's `weak` flag (writing: below half its row
maximum); comprehension incorrect answers get review links. Remediation opens
existing Practice exercises filtered by skill, level and exercise type. This is
a teaching suggestion, not a claim that an item calibrates the rubric criterion.
An empty inventory honestly shows no exercises; it never substitutes another
skill. Speaking pronunciation suggests Listen & Repeat; writing spelling suggests
Spelling, grammar suggests Cloze, sentences/cohesion suggest Word Order, and
other writing criteria suggest Writing Prompt.

## Persistence and ownership

Migration `20261028000002_exam_reports.sql` creates a user-owned JSONB snapshot
per attempt and is registered in server startup migrations and schema of record.
It does not recreate the engine table. RLS is enabled; anon/authenticated Data API
roles receive no access, since Franco uses custom opaque Bearer sessions.
All API reads and writes constrain authenticated `user_id`. Refresh replaces the
snapshot for that attempt, preserving the original history ordering date. History
shows up to 100 attempts with all four scores; compare same-level, same-rubric
attempts only. No provider data, credentials or answer keys are sent to the UI.

```mermaid
flowchart LR
  Engine[FRA-188 completed stored session] --> API[Owner-scoped report POST]
  Content[Matching content expectations] --> API
  Grades[Future FRA-189/190 stored-grade adapter] -.-> API
  API --> Reports[(exam_reports practice snapshots)]
  Reports --> History[Report and attempt history]
  History --> Practice[Existing filtered exercises]
```

## Validation

`node scripts/test-exam-reports.mjs` exercises scores, uncertain/missing grades,
partial totals, identity/variant independence, ownership, persistence refresh,
revised prompts and missing dependency tables using a query double. Presenter
tests verify target wording and remediation routes. `scripts/verify-exam-report-ui.mjs`
uses local, explicitly synthetic fixtures only. No synthetic scores are learner
history or calibration evidence. Migration execution against PostgreSQL and live
upstream integration still require verification after the dependency merges.


### Continuation verification

The earlier `Correction en attente` timeout could not be reproduced from the
inherited worktree. Tracing the fixture through `buildExamReport`,
`criterionStatus`, and history selection found the pending state intact. The
original exact-text assertion passed before changing the interaction checks.
The verifier now uses real, actionable browser clicks instead of synthetic
`dispatchEvent` clicks and switches between pending and graded attempts three
times per theme, checking that previous numeric criteria disappear. The exact
pending-text assertion remains unchanged. This strengthens regression coverage;
it does not establish the cause of the unavailable earlier failure.

Synchronous Git child-process calls failed in the current sandbox; the verifier
uses asynchronous `execFile` instead. Tests and browser verification required
local IPC/loopback permissions. No dependencies were installed (`node_modules`
was already present), no services were purchased, and no graders were invoked.

Validation: `lint:ui`, `typecheck`, the full `npm test` chain (including pre/post
checks), `build`, and browser verification all passed. Rendered evidence, in the
redesign app shell with synthetic report fixtures, is in
`docs/redesign/evidence/fra-192/after/`: the report (light and dark), a pending
attempt picked from the history, and the phone layout. `/app/exam-reports` is a
new screen, so there is no before; Practice itself is unchanged (remediation
links use its existing `?skill&level&type` deep link). Self-review covered
ticket criteria, shared types/presenters, UI boundary, owner-scoped API queries,
migration/RLS and the documented dependency seams. No P0/P1 found within the
implemented fixture-backed scope. Node 24.22.1 was available; the pinned Node
22.12.0 was not installed, so that exact runtime remains unverified.
