Verdict: FIX-THEN-MERGE

P1 — C2 specification conflict, `server/exam-rules.js:5`.
When a candidate selects C2, the brief's CO30/CE90/PE210 creates independent
comprehension sections in addition to the production exams. Official DALF C2
instead combines oral comprehension/production and written
comprehension/production. The implementation intentionally preserves the
explicit brief rather than silently changing its timing. Resolve the conflict,
or have the author explicitly waive this finding, before presenting this as a
full official-structure C2 mock. Source and details: [engine contract](mock-exam-engine.md).

Reviewed against the initial branch point `8b8f3ce`, including the complete
new-file diff. Ticket scope, FRA-21/FRA-16, shared types, task order, scoped
learner ownership, published-only pools, immutable snapshots, deadline races,
response secrecy, French errors/title/media controls, and persistence were
checked. No shared display presenter was needed: the clock formatting has one
consumer. Grading/generation/score reporting remain outside this change.

| Validation | Result |
| --- | --- |
| npm ci | PASS (approved esbuild execution) |
| npm run lint:ui | PASS |
| npm run typecheck | PASS |
| npm test | PASS, including pretest and posttest |
| npm run build | PASS |
| Browser smoke test | PASS, fixture API and fake microphone |
| Visual inspection | PASS, both themes/mobile; screenshots linked below |
| Live PostgreSQL / real exam bank | NOT RUN |

Evidence: [before navigation](screenshots/fra-188/before-practice-light.png),
[after navigation](screenshots/fra-188/after-practice-light.png),
[French exam](screenshots/fra-188/session-light.png),
[dark exam](screenshots/fra-188/session-dark.png),
[mobile](screenshots/fra-188/session-mobile.png),
[writing](screenshots/fra-188/writing-light.png),
[speaking](screenshots/fra-188/speaking-light.png).
Setup/preparation/completion and dark counterparts are in the same directory.

The active section's clock continues during disconnects, as expressly required.
Later sections wait for the candidate to start. This remains a human sanity
check item. No real audio quality or live database behavior is claimed verified.
