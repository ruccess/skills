---
name: grill
description: Use when a plan or design needs stress-testing before it is finalized — interrogating assumptions branch by branch against the project's code, terminology, and documented decisions.
---

# grill — Interrogate the plan

## Core
Stress-test a proposed plan or design before it is finalized. Facts belong to the repository: look them up in code, docs, glossary and recorded decisions. Decisions belong to the user: put each one to them with your recommended answer. Settled decisions stand unless evidence contradicts them. To explore together or leave questions open, talk it through instead of grilling.

A choice is **material** when its answer changes correctness, behavior a user or caller can observe, data shape or persistence, a public interface, security or permissions, or work costly to undo.

## Pick the depth
- **Scaled (default)**: walk only the material branches. A plan with none needs no grill; say so in one line.
- **Relentless**: only when the user explicitly asks for exhaustive questioning, with nothing skipped. Invoking `grill` by name or as a `/conduct` stage uses scaled depth. Work the decision tree in rounds. Each round asks the whole frontier: every open decision whose prerequisites are settled and whose answer no other question in the round could change, numbered, each with your recommended answer and worded so "yes" accepts it. Before sending a round, check each pair; when one answer would change the other question, keep the prerequisite and move the dependent question to a later round. Recompute the frontier from the answers and continue until it is empty, then hold the plan until the user confirms the shared understanding. A user who asks for one question at a time gets one per round.

## Rules
1. **Fix the review target**: state the plan or design under test and carry forward its agreed constraints.
2. **Look facts up**: when code, docs or decisions answer a question, cite them and move on. For a fact that needs digging, dispatch a subagent with a fresh context rather than asking the user. Cross-reference code immediately when it contradicts a claim.
3. **Stress with scenarios**: drive each branch with a concrete case — a success path, an edge, a partial failure, a rollback, an older client or a concurrent writer — and check whether the boundaries and acceptance criteria hold.
4. **Ask in scaled depth**: ask a single focused question with your recommendation and its trade-off, then wait for the answer. Record lower-impact uncertainty as a residual risk instead of asking.
5. **Update proportionally**: revise the existing plan or design when the review changes it. Add glossary or ADR documentation only when repository policy requires it or the decision has durable value; an ADR also needs a decision that is hard to reverse, surprising without context and the result of a real trade-off. Apply the repository's document checks to files actually changed.

## Done when
Every branch the chosen depth covers is resolved or explicitly blocks implementation, the reviewed plan reflects the resulting changes, and touched documents pass their checks.

---
Distilled from Matt Pocock's [`grilling` and `grill-with-docs`](https://github.com/mattpocock/skills/tree/61703f8f71d668e40369940cc95e0d758d02e67b/skills) (MIT).
