# Tidy: clean up this task's diff without changing behavior

Work from this task's diff; read surrounding code only to establish usage or intent. Make the smallest cleanup the evidence supports, and preserve unrelated user changes. (After Kent Beck's *Tidy First?*.)

1. **Unused code**: a search with no callers gives a candidate, not proof. Before deleting an export, file or dependency, check dynamic loading, framework registration, package exports, external consumers and import side effects. Remove what this task demonstrably abandoned; keep and report the rest.
2. **Leftovers**: remove this task's accidental debug output, temporary files and test `.only`. Check intent before touching `.skip`, TODOs or logs: keep documented quarantines, planned work, and operational or audit logging.
3. **Placement and names**: put new files where neighboring files of that kind live. Rename only when no public name, serialization or reflection lookup changes.
4. **Comments that disagree with code**: correct the comment only when requirements, tests or callers show it is stale. Otherwise keep both and report the mismatch, since the code may be the bug.
5. **Size**: length and nesting alone are no reason to split. Extract only when it reads better and control flow, evaluation order and side effects stay the same.

A bug fix, performance change, new abstraction or API change is not a tidy: leave the code as it is and report it.

After editing, review the cleanup diff for changed interfaces, return values, errors, side effects and order. Re-run the checks it affects, and name what no check covers; passing tests alone do not prove behavior is preserved. With no edits, no re-run is needed.

Commit the cleanup separately from the feature, as `refactor:` or `chore:` where the repository uses conventional commits.
