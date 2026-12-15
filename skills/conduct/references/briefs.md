# Brief templates for conduct

Fill each field; delete a field only when it truly does not apply. A sub-session gets the implementer brief, with its deliverable (branch, PR, or repository) in `Done when`. Keep briefs short and point to files instead of pasting history.

## Implementer

```
Goal: <one behavior this unit delivers, and where it sits in the overall change>
Read first: <paths to the spec, plan section, or issue; the exact values live there>
Decisions already made: <interfaces and choices from earlier units or the user>
Ruled out: <approaches already rejected, with one-line reasons>
Scope: <files or areas you may change>; do not touch <out-of-scope areas>
Done when: <observable result and the verification command to run once at the end>
Skill: load <dev-build | tidy | korean-docs> with your skill tool and follow it; only if loading fails, read <absolute path to its SKILL.md>
Do not spawn subagents or sessions. If the request is ambiguous, stop and return questions instead of guessing.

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
Do not edit files or run commands that change them. Read the diff and only the files it touches; do not survey the rest of the repository.
Do not take the report's claims as proof; check them against the diff.
For each requirement in the brief: satisfied / unsatisfied / cannot tell from the diff, with the line or test that shows it.
Findings: blocker / should-fix / minor, each with location and consequence. Zero findings is a valid answer.
Run <verification command> once and quote its result. Mark any other check that needs running code, so the conductor can delegate it.
```

## Merger

```
Integrate these branches into <integration branch>: <list, in order>
Each branch's unit and its verifier verdict: <pointers>
Resolve conflicts only where both intents are clear from the briefs; otherwise stop and report the conflict.
Run <verification command> once after the last merge and report the result verbatim.
Do not spawn subagents.
```
