# Exam prep hub data: `GET /api/me/exam/overview` (FRA-274)

One Bearer-authenticated call gives the Exam prep hub (FRA-277) everything it
shows. It reads only; nothing here writes.

```mermaid
flowchart LR
  subgraph Browser
    Hub["Exam prep hub<br/>/app/exam (FRA-277)"]
  end
  subgraph API["Node API (server/)"]
    Route["index.js<br/>GET /api/me/exam/overview<br/>Bearer session → user"]
    Overview["exam-overview.js<br/>resolveExam · nextMock<br/>historyRows · buildSections"]
    Today["today.js<br/>loadLevelTotals · estimatesBlock"]
    Rules["exam-rules.js<br/>EXAM_TIMINGS · production tasks"]
    NCLC["shared/nclc.js · shared/practice-estimate.js<br/>(FRA-269)"]
  end
  subgraph DB["Supabase PostgreSQL"]
    Profiles[("learner_profiles<br/>goal_detail · level · target")]
    Sessions[("exam_sessions<br/>(FRA-188, PR #157)")]
    Reports[("exam_reports<br/>(FRA-192, PR #160)")]
    Attempts[("learning_attempts<br/>+ content_items")]
    Content[("content_items/revisions<br/>published exam papers")]
  end
  Hub -- "?exam=tcf_canada|tef_canada|delf_dalf" --> Route --> Overview
  Overview --> Profiles
  Overview -- "open attempt" --> Sessions
  Overview -- "mock history" --> Reports
  Overview -- "papers at level (DELF/DALF)" --> Content
  Overview --> Today --> Attempts
  Today --> NCLC
  Overview --> NCLC
  Overview --> Rules
  Overview -- "JSON" --> Hub
```

## Rules

- **Exam:** `?exam=` wins, then the learner's exam goal, then TCF Canada. An
  unknown value is a 400.
- **Empty history works:** no attempts give empty `history`, sections with
  `last_attempt: null`, and a `next_mock`.
- **Degrades per block:** a failing source (e.g. `exam_reports` before its
  migration runs) is listed in `unavailable`; the rest still returns.
- **NCLC only on the exam's own scale.** A section scored /699 or /20 on a
  TCF/TEF Canada attempt converts through IRCC's chart (`shared/nclc.js`). A
  raw count of right answers is never converted. DELF/DALF report CEFR.
- **Estimates** are FRA-269's practice-grade NCLC ranges, computed by the same
  loader as Today, for TCF and TEF Canada only.
- **Mocks today are DELF/DALF only.** FRA-188 builds DELF/DALF papers, so TCF
  and TEF Canada show `next_mock.status: unavailable` and no history until
  their papers exist.

Tests: `scripts/test-exam-overview.mjs` (unit, in `npm test`) and
`scripts/test-exam-overview-api.mjs` (real Postgres, CI Integration B).
