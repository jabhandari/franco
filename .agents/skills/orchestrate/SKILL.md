---
name: orchestrate
description: "Coordinate a multi-part piece of work in this repo as a task DAG — triage first, then dispatch each node headlessly to the cheapest model tier that meets its acceptance criteria via claude -p, and verify every node's output before integrating it. Use only when the user explicitly asks to orchestrate, fan out, or run subagents/workers on a task. Never trigger for a single mechanical edit or a task one agent can finish directly."
---

# Orchestrate

## Purpose

Split work that is genuinely parallel or mixed-difficulty into a small DAG of self-contained tasks, run each at the cheapest sufficient model tier, and integrate only verified results. Orchestration is overhead: it must earn its tokens by parallelism or by tier savings, or it shouldn't happen. This mirrors the Orchestration section in AGENTS.md — if the two disagree, AGENTS.md wins.

## Workflow

1. **Triage gate — decide whether to orchestrate at all.** Skip orchestration and do the work directly when ANY of these hold:
   - The task is a single mechanical edit (rename, format, one-file fix, config bump).
   - The work decomposes into fewer than 2 independent nodes.
   - Every node needs the same tier and they must run strictly in sequence.
   - The user didn't explicitly ask for orchestration.
   State the gate outcome in one line before proceeding ("Orchestrating: 4 nodes, 2 tiers" or "Not orchestrating: single mechanical edit — doing it directly").
2. **Build the DAG.** Nodes are self-contained work units with: a one-line goal, exact scope (files/area), acceptance criteria, dependencies (edges), and an output artifact (a diff, a file, or a report). A node brief must be executable by an agent that has never seen this conversation.
3. **Route each node** with the table below. Default to the cheapest tier; promote a node only when its acceptance criteria demand it (ambiguous requirements, cross-file reasoning, review/judgment work).
4. **Dispatch headlessly**, one `claude -p` per node, in dependency order; independent nodes may run in parallel (`claude -p` has no output-file flag — capture stdout with shell redirection):
   ```
   claude -p --model <model> --permission-mode acceptEdits --allowedTools "Bash(npm run lint:ui *),Bash(npm run typecheck *),Bash(npm test *),Bash(npm run build *),Bash(git status *),Bash(git diff *)" --output-format json "<brief>" > <node-output-file>
   ```
   The `--allowedTools` entry is required, not optional: under `acceptEdits`, shell commands other than the read-only set still need an explicit allow rule, so without it a worker cannot run the repo checks in step 5 unattended. Keep the list scoped to the checks and the read-only git commands above — workers never commit or push.
   The brief repeats the goal, scope, acceptance criteria, and the standing prohibitions (never merge, never push to another author's branch, never touch files outside scope).
5. **Verify before integrate — mandatory, per node.** Read the node's diff/output yourself; run the repo checks that apply (`npm run lint:ui`, `npm test`, `npm run build`, or the node's own acceptance test). A node that fails verification is re-dispatched once with the failure attached; a second failure escalates to a higher tier or back to the user — it is never integrated on hope.
6. **Integrate in dependency order**, then run the full check suite once on the combined result (node-level green does not imply integration green).
7. **Report.** One summary: DAG outcome per node (tier used, verified how), total failures/re-dispatches, and what was integrated. No per-node transcripts unless asked.

## Routing table

| Task class | Examples | Tier | Model |
| --- | --- | --- | --- |
| Mechanical | renames, formatting, scaffolding, boilerplate, find-and-replace, file moves | economy (smallest available) | claude-haiku-5-5 |
| Standard implementation | a ticket node with clear acceptance criteria, tests to write against a known pattern, docs | standard (mid-tier) | claude-sonnet-5-5 |
| Judgment / integration | cross-file refactors, architecture choices, code review, debugging unknown failures, final verification | frontier (strongest available) | claude-opus-5-5 |

Resolve `<model>` for each tier from the table above. Model IDs change; re-check the current IDs at dispatch time — this table pins classes, not product names. There is no reasoning-effort flag: effort is set by model choice only.

## Output Contract

- The triage verdict line, the DAG (nodes, tiers, edges), per-node verification results, and a final integrated result with the full-suite check output.
- Any node that was re-dispatched or escalated is named, with the reason.

## Operating Rules

- Verify-before-integrate is not optional and cannot be waived by schedule pressure; unverified output is treated as not done.
- Workers get the minimum context their node needs — briefs are self-contained, and no node's brief leaks another node's in-progress output.
- Workers never merge PRs, never push to branches they weren't assigned, and never widen their own scope; scope questions come back to the orchestrator.
- Depth limit: one level. Workers do not orchestrate their own sub-DAGs.
- If dispatch tooling (`claude -p`) is unavailable, stop and say so — do not silently do all the work yourself and call it orchestration.
