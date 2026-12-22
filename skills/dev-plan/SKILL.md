---
name: dev-plan
description: Use when an agreed development task needs a written implementation plan, dependency-aware work breakdown, or isolated workspace before coding.
---

# dev-plan — Start a task

## Core
Turn agreed requirements into a plan of small, independently verifiable user-observable behaviors. Reuse decisions already established in the conversation, issue, spec, or approved design without asking for them again. If a material choice still affects correctness or scope, resolve it before implementation. Use `brainstorm` only when the design itself remains genuinely open.

## Steps
1. **Establish the agreement**: collect the goal, scope, constraints, and observable done-criteria from existing context. A technical choice the user reserved for discussion is still open design, even when the outcome is clear: discuss it with the user before planning (call the Skill tool with `brainstorm`). A delegated worker that cannot hold that conversation stops and returns the choice as an open question. Otherwise ask only about unresolved assumptions that would materially change correctness, scope, or an irreversible decision. Batch related questions. Do not reopen agreed choices.
2. **Load project rules**: read the target repository's AGENTS.md / CLAUDE.md / CONTRIBUTING. Repo-specific rules (branching, commits, verification commands) override this skill.
3. **Isolate the workspace**: if the project ships its own task-start script or skill, follow it. Otherwise create a git worktree or a new branch.
4. **Check shared decisions before slicing**: when paths share state, a rule or an effect, trace them in the code. Record the agreed owner and how each path uses it. Define an end-to-end scenario that verifies the rule across all participating paths, from their entry points through the affected outcomes. Include overlap or retries where relevant. Resolve gaps before assigning work. Reuse existing boundaries. Introduce shared code with the first behavior that needs it unless a separately verifiable prerequisite genuinely blocks that behavior.
   - Separate prerequisites for starting the work from dependencies between slices. Investigate implementation facts such as schema support in the code. In a draft with missing evidence, name the check and what it blocks. Ask the user about unresolved outcomes, not which storage mechanism to use, unless they requested that discussion.
5. **Show the design before slicing**: when the work adds or removes a table, column, module, public function or endpoint, job or infrastructure resource, or changes its shape or contract, the plan opens with a design section. Skip it when only the inside of existing code changes.
   - List all of them together. Give each addition the reason the existing ones are not enough.
   - For each public function or endpoint, give its name, what callers pass, what they get back including failures, and who calls it. Propose a name by the repository's conventions instead of leaving it for later.
   - Trace the main request through the modules that handle it, naming the file that holds each new responsibility.
   - In this section, mark each material choice the user has not agreed, such as new storage or a public interface, as a recommendation awaiting confirmation. Recommend the mechanism yourself instead of asking an open question. End your reply with one request that names each of those items instead of pointing to a section or number, and do not build what depends on one until the user answers.
6. **Write the plan**: split work into tracer-bullet slices, each a narrow vertical path delivering a complete behavior a user or caller can observe and verify. For each slice state its acceptance evidence, risks, and only the earlier slices that truly block it; layer order and preferred implementation order are not blocking edges. Keep each slice small enough to implement and review independently. A behavior-preserving prefactor that makes the change easy may come first; label it a prerequisite verified by existing checks. Cross-cutting migrations may use an explicit expand–migrate–contract sequence when no vertical slice can stay valid alone.
   - **Seams**: name each behavior slice's seam, the public interface where the test observes the behavior. A prerequisite with no observable behavior names the existing checks that cover it instead. Prefer existing seams and the highest one that still observes the behavior; fewer seams across the plan is better. Give each seam a one-line note on what it catches and what it misses. Propose a new seam only when none exists, and say why. An approved plan settles its seams for `dev-build`.
7. **Preserve source traceability**: the plan carries two required sections:
   - **Requirements traceability table** — one row per requirement item in the source document (ticket, story, spec), including one-line notes, hold/pending items, appendices, and sections appended at the bottom of the source. Columns: source item (link or anchor), the source's version or last-edited timestamp when it records one, where the plan addresses it, and how `dev-ship` will verify it. The source document stays the single source of truth — this table is a snapshot stamped with when it was taken, never a replacement.
   - **Open questions** — unresolved items found while filling the table. Ask material correctness or scope questions before build; record non-blocking follow-ups without forcing a decision.
8. **Stress-test when warranted**: use `grill` only when the proposed plan has consequential assumptions, failure modes, or disputed trade-offs. A plan that touches none of the risk surfaces `dev-ship` lists and leaves no open question does not require a grill pass.

## Slice example
For "add and remove favorites with a visible list," a slice is **add a favorite from the UI, persist it, and show it in the list after reload**. A second slice removes a favorite through the same path. Each can demonstrate a requested outcome. "Add the table, then endpoints, then UI, then integration tests" is layer-first even when each step has its own tests. Apply this distinction at the highest meaningful boundary of the requested work; a backend-only task need not invent a UI. Enabling schema work may be a prerequisite, but label it as such rather than calling it a completed behavior.

## Done when
A traceable plan exists, everything it adds is listed with its reason, every behavior slice has a named seam, observable acceptance evidence and real blocking edges, material correctness questions and awaited confirmations are resolved, and the workspace is ready. Next: `dev-build`.

---
Selectively adapted, not copied, from Matt Pocock's [`to-tickets`](https://github.com/mattpocock/skills/blob/61703f8f71d668e40369940cc95e0d758d02e67b/skills/engineering/to-tickets/SKILL.md) and [`to-spec`](https://github.com/mattpocock/skills/blob/61703f8f71d668e40369940cc95e0d758d02e67b/skills/engineering/to-spec/SKILL.md).
