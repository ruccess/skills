---
name: grill
description: Use when a plan or design needs stress-testing before it is finalized — interrogating assumptions branch by branch against the project's code, terminology, and documented decisions.
---

# grill — Interrogate the plan

## Core
Stress-test a proposed plan or design before it is finalized. Facts belong to the repository: look them up in code, docs, glossary and recorded decisions. Decisions belong to the user: put each one to them with your recommended answer. Settled decisions stand unless evidence contradicts them. To explore together or leave questions open, use `thinker` instead.

A choice is **material** when its answer changes correctness, behavior a user or caller can observe, data shape or persistence, a public interface, security or permissions, or work costly to undo.

## Pick the depth
- **Scaled (default)**: walk only the material branches. A plan with none needs no grill; say so in one line.
- **Relentless**: only when the user explicitly asks for exhaustive questioning, with nothing skipped. Invoking `grill` by name or as a `/conduct` stage uses scaled depth. Walk every branch of the decision tree, resolving dependencies between decisions in order, until you share one understanding of the plan. Every open branch gets its question; hold the plan until the user confirms that understanding.

## Rules
1. **Fix the review target**: state the plan or design under test and carry forward its agreed constraints.
2. **Look facts up**: when code, docs or decisions answer a question, cite them and move on. Cross-reference code immediately when it contradicts a claim.
3. **Stress with scenarios**: drive each branch with a concrete case — a success path, an edge, a partial failure, a rollback, an older client or a concurrent writer — and check whether the boundaries and acceptance criteria hold.
4. **One question per turn**: ask a single focused question with your recommendation and its trade-off, then wait for the answer. In scaled depth, record lower-impact uncertainty as a residual risk instead of asking.
5. **Update proportionally**: revise the existing plan or design when the review changes it. Add glossary or ADR documentation only when repository policy requires it or the decision has durable value; an ADR also needs a decision that is hard to reverse, surprising without context and the result of a real trade-off. Apply the repository's document checks to files actually changed.

## Done when
Every branch the chosen depth covers is resolved or explicitly blocks implementation, the reviewed plan reflects the resulting changes, and touched documents pass their checks.

---
Distilled from Matt Pocock's [`grilling` and `grill-with-docs`](https://github.com/mattpocock/skills/tree/e9fcdf95b402d360f90f1db8d776d5dd450f9234/skills) (MIT).
