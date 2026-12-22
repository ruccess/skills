---
name: brainstorm
description: Use when a change to build has unresolved requirements, open design choices or a technical choice the user wants to discuss. Skip fully settled changes and open-ended exploration with nothing to build yet.
---

# brainstorm — Idea to approved design

## Gate
Treat pending technical discussions requested by the user as open design choices, even for a local change with agreed behavior.
Do not implement while a material requirement or design choice is unresolved. A choice is **material** when its answer changes correctness, behavior a user or caller can observe, data shape or persistence, a public interface, security or permissions, or work costly to undo. A request to skip design does not settle such a choice. Exploration or learning with no change to build is ordinary conversation, outside this gate. Reuse agreements from the conversation, issue, spec or approved design. When the requested behavior and relevant choices are settled, skip brainstorming and proceed within scope without asking for approval again. For a plan-only request, state the next action and stop without an offer to start.

## Process
1. **Recover existing agreement**: identify settled goals, constraints, boundaries, and success criteria from current context. Do not reopen them unless new evidence creates a contradiction.
2. **Explore context**: files, docs, recent commits. Facts come from the repository; ask the user only for decisions.
3. **Find material gaps**: identify subsystem boundaries and dependencies. When paths share state or effects, trace who makes each decision and what happens on overlap, retry or failure. An agreed outcome can leave ownership or execution order open.
   - Include every technical choice the user explicitly asks to discuss. Otherwise ask about outcomes and material trade-offs. Discover or decide routine mechanics yourself, even when the repository gives no guidance.
   - Ask one focused question with a recommendation, then end the turn. Do not append requests for setup details, technology preferences or answers to later questions.
4. **Compare real alternatives**: when a material choice genuinely has multiple viable approaches, present 2–3 with trade-offs and a recommendation. Do not manufacture alternatives for a concrete change.
   - When the request follows repeated failures, first explain the structural cause that connects them, citing those failures, and say which options remove it.
   - Make them differ in structure: where the state lives, who makes the decision, what calls what. Variations of one structure are one option.
   - Walk the next change the user or repository already expects through every option, including the ones you reject, and name what each would have to edit.
   - Order the options from smallest to largest, counting both the new things to run and maintain and the existing code or data to convert. Start at the smallest and move up only when something you can cite rules it out: a stated number, tolerance or need, an expected change, a repository rule, or a failure from step 3 that breaks correctness or security. Easier operation or good practice that nobody asked for rules nothing out. If an unknown number decides it, ask for that number. For each larger option, say what it adds and which need or number would make it worth it.
5. **Present the changed design**: scale detail to risk.
   - When the design adds, removes or reshapes structure, open with one list of every table, column, module, public function, job and infrastructure resource it adds, changes or removes. Give each addition the reason the existing ones are not enough. Place and name it by the repository's conventions.
   - Name what callers will call, what it takes and returns, and which behavior changes for existing users or callers.
   - Seek approval for new or changed material choices; existing approval carries forward. The closing request names each new table, store, public interface and infrastructure resource it covers, even when your one question is about something else. Word it so a plain yes accepts both the recommendation and the named items.
6. **Record when useful**: write a short design doc when repository rules require one or complexity, handoff, or durable rationale makes it valuable. Do not create a document solely as a gate.

## Done when
No material design assumption remains unresolved, and any new or changed design has user approval. Use `dev-plan` when a written breakdown or isolated workspace is needed; otherwise a concrete agreed change may proceed to `dev-build`.

---
Distilled from [obra/superpowers](https://github.com/obra/superpowers) `brainstorming` (MIT).
