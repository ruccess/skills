# Brief templates for conduct

Fill each field; delete a field only when it truly does not apply. A sub-session gets the implementer brief, with its deliverable (branch, PR, or repository) in `Done when`. Keep briefs short and point to files instead of pasting history.

## Implementer

```
Goal: <one behavior this unit delivers, and where it sits in the overall change>
Read first: <paths to the spec, plan section, issue, or shared exploration notes; the exact values live there>
Decisions already made: <interfaces and choices from earlier units or the user>
Shared rule, if applicable: <owner, participating paths, required behavior under overlap or failure, and how to verify it>
Ruled out: <approaches already rejected, with one-line reasons>
Scope: <files or areas you may change>; do not touch <out-of-scope areas>
Done when: <observable result and the verification command to run once at the end>
Skill: call the Skill tool with <dev-build | tidy | korean-docs> and follow it; only if that fails, read <absolute path to its SKILL.md>
Do not spawn subagents or sessions. If the request is ambiguous, stop and return questions instead of guessing.
If the change would duplicate or bypass a shared decision, pause the affected work. Return BLOCKED with the paths, failure scenario and decision needed before resuming.

Report (15 lines max):
Status: DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED
Changed files: <list>
Verification: <command> -> pass/fail, failure text verbatim
Concerns or open questions: <or "none">
```

## Verifier

```
Judge whether this change meets its requirements. You did not write it.
Inputs: the brief <path or text>, the implementer report <path or text>, the diff <command or path>
Do not edit or delegate. Start with the diff. Trace relevant callers, guards, tests and rules, even in unchanged files, to assess impact and verify findings.
Check the claims independently. For each unit and requirement, report satisfied / unsatisfied / insufficient evidence, citing the line or test or naming the missing check.
Where paths share a rule, trace each path to <owner> and check <scenario>. Report a separate design verdict with evidence of any bypass, duplicated decision or conflicting write. Link related findings across units by cause.
Findings: blocker / should-fix / minor, each with location and consequence. Zero findings is a valid answer.
Run <assigned verification command> once for <revision> and quote its result. Report any blocked check and why, naming any missing capability.
On re-review, inspect all edits since <last reviewed revision>, including changed test assertions. State which earlier conclusions still hold and recheck affected requirements.
```

## Merger

```
Integrate these branches into <integration branch>: <list, in order>
Each branch's unit and its verifier verdict: <pointers>
Resolve conflicts only where both intents are clear from the briefs; otherwise stop and report the conflict.
Run <verification command> once after the last merge and report the result verbatim.
Do not spawn subagents.
```
