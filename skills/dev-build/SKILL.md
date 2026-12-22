---
name: dev-build
description: Use when implementing an agreed change in code, configuration, or documentation, including small and one-line changes, and verifying it in small reviewable steps, or when cleaning up the current task's changes before review. Do not invoke for questions, reviews, evaluations, or planning-only requests.
---

# dev-build — Implement

## Gate
For a request that only cleans up finished work, go straight to step 8.
A technical choice the user reserved for discussion is still open design, even when the outcome is clear: discuss it with the user before implementing (call the Skill tool with `brainstorm`). A delegated worker that cannot hold that conversation stops and returns the choice as an open question.
Implementation needs an agreed scope in the conversation, issue, spec, or plan. Do not stop merely because no separate plan file exists: a concrete agreed bug fix can proceed, including when the user explicitly asked not to create one. Write a plan when repository rules require it or the change is complex enough that sequencing, traceability, or handoff would otherwise be unclear. If a material correctness or scope assumption is unresolved, ask before changing code.

## Steps
1. Load repository instructions and inspect the starting diff so existing user changes are identified and preserved. If the project has its own execution loop, use it.
2. **Find the owner before each slice's first edit**: search the repository, including files outside your scope, for code that already writes the state, applies the rule or causes the effect this slice needs. The **owner** is the place that makes the change together with its rule and effects, such as clearing a cache. A storage call owns only a write that carries neither. Without a file list, your scope is the paths the slice has to change.
   - The plan or brief names an owner, or one place already is: go through it. If it lacks what you need and is out of your scope, stop before editing.
   - The slice would repeat a rule or an effect that belongs to a write: settle one owner first, unless the user or an approved plan accepted that copy. With the owner in scope, move the existing places in scope onto it as a separate behavior-preserving step, add the new path through it and report the places left out. With the owner out of scope or a material choice, stop before editing.
   - A scope limit, passing tests or a note for a later slice does not justify the copy. When you stop, a delegated worker returns BLOCKED with the existing places, the failure scenario if the copy lands, the decision needed and a recommended owner; when working directly, resolve it with the user.
   - Duplication the slice does not add to is not part of this change; report it. For any other repeated helper, call the existing one if you can reach it, otherwise proceed and report it.
3. For a testable behavior change, test at the slice's **seam**, the public interface where the test observes the behavior. Use the seam an approved plan or agreement names, even when an internal function looks easier to reach. Without an agreed seam, pick the highest existing public seam that observes the behavior and state it before writing the test. Take the expected result from a spec example, a worked case, or a fixed literal; a value recomputed the way the code computes it is **tautological** and proves nothing. Example: assert that the public price parser returns the spec's literal `1250` for `"$12.50"`, rather than comparing a private helper with a duplicate parsing formula. Assert outcomes through the seam, such as the public receipt, rather than mocking internal collaborators or testing private methods. Mock an external boundary only when needed to observe the public contract, and take the mock's behavior from the dependency's docs, types or a recorded response; a mock that returns what the real dependency never would is **mock drift**.
4. Work one slice at a time: write one focused failing behavior test, see it go **red** for the expected reason, then add the minimum implementation consistent with the design. If a copy, a bypass of the owner or a workaround repeated from another path turns out to be needed midway, pause the affected work and return to step 2 with the failure scenario. Resume with a supported decision and verify the paths together. Do not batch speculative tests or implementation.
5. A change with no executable interface to observe — documentation, static configuration, generated artifacts — gets checks appropriate to the artifact and its consumers instead of an invented unit test. A behavior change that skips test-first must name the seam that is missing; inconvenience, time pressure, or an untested neighborhood is not a missing seam. Respect all repository-mandated checks.
6. Run affected verification after each meaningful slice. Verify explicitly requested preservation cases too. Confirm existing checks cover them or exercise them within the agreed test scope. Resolve relevant failures before dependent work. Repeat a passing check only when later changes affect its inputs or repository policy requires it. Group commits by coherent, reviewable change, following repository rules and user instructions.
7. If implementation evidence contradicts the agreement, stop before expanding scope. Resolve the material decision and update the existing issue, spec, or plan when it is the recorded source; do not create documentation solely to satisfy this workflow.
8. **Tidy**: read `references/tidy.md` and clean up this task's own diff by it. Report uncertain usage or intent instead of forcing a change.

## Done when
All agreed slices are implemented, their observable behavior is supported by applicable evidence, required checks pass, and this task's diff is tidied without disturbing user changes. Next: `dev-ship` only when the user requested a PR or the agreed delivery plan includes one; otherwise report completion within the requested scope.

---
Selectively adapted, not copied, from Matt Pocock's [`tdd`](https://github.com/mattpocock/skills/blob/61703f8f71d668e40369940cc95e0d758d02e67b/skills/engineering/tdd/SKILL.md).
