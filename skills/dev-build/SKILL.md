---
name: dev-build
description: Use when implementing an agreed change in code, configuration, or documentation and verifying it in small reviewable steps. Do not invoke for questions, reviews, evaluations, or planning-only requests.
---

# dev-build — Implement

## Gate
A technical choice the user reserved for discussion is still open design, even when the outcome is clear: discuss it with the user before implementing (call the Skill tool with `brainstorm`). A delegated worker that cannot hold that conversation stops and returns the choice as an open question.
Implementation needs an agreed scope in the conversation, issue, spec, or plan. Do not stop merely because no separate plan file exists: a concrete agreed bug fix can proceed, including when the user explicitly asked not to create one. Write a plan when repository rules require it or the change is complex enough that sequencing, traceability, or handoff would otherwise be unclear. If a material correctness or scope assumption is unresolved, ask before changing code.

## Steps
1. Load repository instructions and inspect the starting diff so existing user changes are identified and preserved. If the project has its own execution loop, use it.
2. For a testable behavior change, test at the slice's **seam**, the public interface where the test observes the behavior. Use the seam an approved plan or agreement names, even when an internal function looks easier to reach. Without an agreed seam, pick the highest existing public seam that observes the behavior and state it before writing the test. Take the expected result from a spec example, a worked case, or a fixed literal; a value recomputed the way the code computes it is **tautological** and proves nothing. Example: assert that the public price parser returns the spec's literal `1250` for `"$12.50"`, rather than comparing a private helper with a duplicate parsing formula. Assert outcomes through the seam, such as the public receipt, rather than mocking internal collaborators or testing private methods. Mock an external boundary only when needed to observe the public contract, and take the mock's behavior from the dependency's docs, types or a recorded response; a mock that returns what the real dependency never would is **mock drift**.
3. Work one slice at a time: write one focused failing behavior test, see it go **red** for the expected reason, then add the minimum implementation consistent with the design. If passing would duplicate a shared decision, bypass its owner or repeat a workaround from another path, pause affected work before patching. Report the paths, failure scenario and missing decision to the conductor. When working directly, revisit the design and resolve material choices with the user. Resume with a supported decision and verify the paths together. Do not batch speculative tests or implementation.
4. A change with no executable interface to observe — documentation, static configuration, generated artifacts — gets checks appropriate to the artifact and its consumers instead of an invented unit test. A behavior change that skips test-first must name the seam that is missing; inconvenience, time pressure, or an untested neighborhood is not a missing seam. Respect all repository-mandated checks.
5. Run affected verification after each meaningful slice. Verify explicitly requested preservation cases too. Confirm existing checks cover them or exercise them within the agreed test scope. Resolve relevant failures before dependent work. Repeat a passing check only when later changes affect its inputs or repository policy requires it. Group commits by coherent, reviewable change, following repository rules and user instructions.
6. If implementation evidence contradicts the agreement, stop before expanding scope. Resolve the material decision and update the existing issue, spec, or plan when it is the recorded source; do not create documentation solely to satisfy this workflow.
7. **Tidy**: call the Skill tool with `tidy` for this task's own diff; its evidence and preservation rules govern cleanup decisions. Where no Skill tool exists, follow `skills/tidy/SKILL.md` inline. Re-run checks affected by cleanup edits; preserve unrelated user changes and uncertain usage or intent, reporting them instead of forcing a change.

## Done when
All agreed slices are implemented, their observable behavior is supported by applicable evidence, required checks pass, and this task's diff is tidied without disturbing user changes. Next: `dev-ship` only when the user requested a PR or the agreed delivery plan includes one; otherwise report completion within the requested scope.

---
Selectively adapted, not copied, from Matt Pocock's [`tdd`](https://github.com/mattpocock/skills/blob/61703f8f71d668e40369940cc95e0d758d02e67b/skills/engineering/tdd/SKILL.md).
