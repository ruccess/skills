# Shared decisions across paths

Read this when a change has more than one path to the same state, rule or side effect, and again when a review finding recurs across units. A local edit needs none of it.

## Own the design before splitting work
Personally trace the relevant source from each entry point through the decision to its effect. Delegated searches locate the code; summaries alone cannot settle the design. Before splitting or assigning implementation, identify which component owns each decision, how the paths reach it and what must hold under overlap, retries or failure. Reuse a sound existing design. Resolve material gaps with the user.

Carry the decision and a scenario spanning the paths into the plan and the affected briefs (the `Shared rule` field in `briefs.md`). Have an independent reviewer trace the integrated paths, including unchanged ones, for bypasses, competing owners and duplicated decisions. Require evidence for the scenario and a separate design verdict in the whole-change review.

## When a worker hits the shared decision
If a worker would have to bypass or duplicate the decision, pause that work and resolve the conflict here rather than letting a local guard land.

## When a finding recurs
For recurring guards or races, recheck ownership across the paths, update the design and the affected briefs, and require a check that exercises the paths together before work resumes.
