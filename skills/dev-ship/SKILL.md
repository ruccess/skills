---
name: dev-ship
description: Use when implementation is complete and the user requests a pull request or the agreed delivery plan includes one. Do not invoke for evaluation, review-only, or push-only requests.
---

# dev-ship — Finalize and draft PR

## Core
Prepare a reviewable Draft PR for the agreed change, with evidence that it meets the requirements and the repository's delivery rules. Review depth follows the actual impact; a gate count or file-count threshold is not a substitute for judgment.

Reuse completed cleanup, review, and verification while their inputs remain unchanged. Establish missing evidence before publishing, and re-check evidence affected by a fix:

| The fix changed | Re-check affected evidence |
|---|---|
| Source code | Cleanup, standards (with structure) and requirements reviews, affected verification |
| Documents only (ADR, README) | Document review and applicable link or documentation-build checks |
| Config, CI, metadata | Consumers of the configuration and affected review or governance requirements |

The table is a starting point. A changed requirement invalidates its requirements review even if code is untouched; changed security or governance evidence needs its own review. Name the input or command behind reused evidence instead of treating an old green result as current proof.

**Repeated failure without new evidence**: after two attempts at the same unresolved cause, report the attempts and blocker. Continue only with a materially different, evidence-backed approach within the authorized scope.

## Review depth
Inspect behavior and consumers: migrations, schemas, public contracts, authentication, authorization, secrets, dependencies, deployment, CI, and runtime configuration may carry risk even in a one-line change. Unknown impact calls for investigation. The user's label "simple" is not evidence of low risk.

A brief inline review fits only when the diff touches none of these surfaces and the given evidence covers every changed behavior. "Small", "simple", or "low-impact" is the outcome of that check, never a reason to skip it. Otherwise run each perspective in a fresh review context that does not inherit this conversation. Both review perspectives still apply; repository-required reviews and checks are never optional. Do not repeat completed work just to produce a checklist.

## Prepare the change
1. **Survey changes**: resolve the base from the existing PR or agreed target branch, otherwise inspect repository promotion rules and the remote default branch; ask only if the target remains ambiguous. Inspect `git diff <base>...HEAD`, staged and unstaged diffs, and untracked files. Identify this task's changes and preserve unrelated work; never discard, stash, or commit it merely to get a clean tree.
2. **Cleanup**: apply `tidy` to this task's changes only when cleanup has not already covered the current diff. Its preservation rules govern what may change. Call the Skill tool with `tidy`; where no Skill tool exists, follow `skills/tidy/SKILL.md` inline.
3. **Review two perspectives**: review **standards** against the repository's documented rules, and check design concerns those rules do not cover against the code-smell baseline in `references/smells.md` (each smell is a judgment call, and a documented repository rule overrides it), and **requirements** against the originating conversation, issue, spec, or plan. Keep findings separate so clean code cannot conceal missing behavior. Cite the violated rule or requirement and the relevant diff; label a design concern as a judgment call, not a hard violation. Skip checks already enforced by tooling. Before reporting a finding, check it against the callers, guards, and tests that reach the changed code; drop it if they rule it out, and label defects already on the base separately from regressions. Zero findings is valid; do not invent one. Treat a reviewer's "no issues" as a claim and confirm it with one targeted check of the riskiest changed path. Grade each finding by consequence, re-judging any label it arrived with:
   - **Blocker**: the intended case is wrong, data or security is at risk, or a stated requirement is missing. Fix within scope or stop.
   - **Should-fix**: a real defect callers will hit within the intended scope, such as swallowed errors, fragile behavior, or tests that assert nothing. Fix within scope or report it as unresolved.
   - **Minor**: style, broader coverage, or rare paths outside the intent. Record it as a follow-up; do not grow the diff for it.
   - **Structure** belongs to the standards review and asks what smells do not: how the change fits the code around it, including unchanged files. Does it repeat a rule or a state change with its effects that another place makes, depend in a direction its neighbors do not, or rebuild what the repository already has? Repeated locks, retries or re-reads across its commits point to the same cause. Passing tests, met requirements and resolved unit findings do not settle it. A clumsy shape in the diff, such as repeated arguments or an unused abstraction, stays a smell: a judgment call that does not hold the PR. Drop a structure finding that a repository rule, the user or an approved plan accepted. Fix it within scope. When the fix would change the agreed design or code outside this change and you can name what breaks if it ships as is, stop before publishing and ask the user, with the places, the consequence and a recommendation. Otherwise record a follow-up.
   A missing requirement is never Minor. Re-review the changed lines after every fix, however small, and re-check affected evidence.
4. **Docs check**: if the diff contains Korean documents with no review result that is still valid for their current text, call the Skill tool with `korean-docs` and run its review on them.
5. **Verify**: establish current results for the project's required tests, lint, type checks, and other applicable checks. Reuse valid results as above; a failed required check blocks publication, even when CI would run it again. Distinguish local verification from CI, deployment, and runtime observations.
6. **Check requirement coverage**: review all source items, including notes, pending items, and appended sections, even without a plan file. When a traceability table exists, compare any recorded source version or last-edited timestamp and re-judge changed items. Mark every row satisfied / unsatisfied / out-of-scope, naming code or tests as proof. Exclusion needs an existing agreed scope boundary or explicit user-approved scope change; missing code is not exclusion evidence. Unsatisfied requirements block publication unless the user explicitly accepts the named gap. Include the completed table and any exclusion evidence in the PR when one exists.
7. **Honor governance**: confirm required checklists, security reviews, ADRs, and other repository delivery rules. An unmet requirement blocks publication; report the missing artifact and practical next step.

## Write and publish the Draft PR
Follow the repository template and branch/commit/PR rules. Scale the body to the change:
- **Change**: the concrete problem and resulting behavior. Use a small before/after example; a diagram or diff sketch is useful only when it explains the change faster.
- **Evidence**: actual before/after observations, regression test results, screenshots, or command output. Report only checks you ran, and keep unrun or unavailable checks explicit; never invent a failing baseline. A PR attempt does not prove CI or deployment succeeded.
- **Impact**: the door (one-way or two-way, as in the merge decision below), the blast radius, affected consumers, material risks, and how the change can be reverted or why reversal is difficult. Apply repository rollback requirements; avoid empty risk boilerplate.

Report the proposed title, concise body summary, and base before publishing; this is not an extra approval request when PR creation is already authorized. Create with `gh pr create --draft` on GitHub or the platform's draft equivalent. Attach the created PR to the task when the environment provides that capability.

## Merge decision
The PR stays a draft unless the repository has opted into auto-merge: a policy already merged on the base branch (`.ruccess/automerge.json` with `"enabled": true`) or an equivalent documented repository rule. In such a repository, a request to open a PR includes carrying out its merge rule; do not wait for a separate go-ahead. Never enable auto-merge in a repository that has not opted in.

Enable auto-merge only when every condition holds:
- **Two-way door**: reverting the merge fully undoes the change. Effects that outlive a revert make it one-way even when no restricted path is touched: messages or payments sent, data deleted or rewritten, a removed public contract, a published artifact. Trace what merging triggers (deploy hooks, jobs, migrations) before deciding.
- **Policy**: no changed path matches the policy's deny list, and the policy file itself is unchanged.
- **Platform gate**: the base branch enforces at least one required check (`gh pr checks --required` lists one, or the branch rules show it). Where nothing is required, enabling auto-merge merges at once, before any check finishes; treat that repository as not ready for auto-merge.
- **Evidence**: local verification passes, every requirement has named proof, the changed behavior was observed through its real entry point rather than inferred from passing tests, and no Blocker, Should-fix or open structure question remains.

When all hold, mark the PR ready and enable auto-merge with the repository's method (`gh pr ready`, then `gh pr merge --auto`). The platform's required checks perform the merge; never merge directly, bypass protections, or edit the policy to qualify.

Otherwise keep the draft, stop, and tell the user which condition failed and what a human must confirm. Say it in the closing report; a note in the PR body alone protects nothing if nobody reads it.

## Closing report
Lead with the PR URL or the concrete blocker, then the merge decision: auto-merge enabled, or the condition that kept the PR a draft. Briefly explain changed behavior, verification evidence, and remaining gaps or risks. Name the command or artifact supporting a claim, and the reason for a material omission. Separate standards findings from requirements gaps when either remains. Do not print empty per-gate status rows or file/line counts unless requested or useful to explain impact.

## Done when
The authorized Draft PR exists with accurate evidence and its merge decision is carried out and reported, or a concrete blocker and the work already completed are reported. No required check, source requirement, or repository rule has been silently dropped.

---
Selected adaptations of Matt Pocock's [code-review](https://github.com/mattpocock/skills/blob/61703f8f71d668e40369940cc95e0d758d02e67b/skills/engineering/code-review/SKILL.md) (including its smell baseline) and [pr](https://github.com/mattpocock/skills/blob/49dd158d1076134a641b33efb035946536778336/skills/engineering/pr/SKILL.md); workflow name and repository-specific delivery rules retained. Review severity and finding verification distilled from t3dotgg/tstack `sol-loop`, obra/superpowers `subagent-driven-development` reviewer rubric, and addyosmani/agent-skills `code-review-and-quality` (all MIT). The merge decision applies ideas from two conference talks, not their code: Matt Pocock's one-way/two-way door triage ("Fixing the PR Bottleneck") and Lauren Tan's enforce-in-checks-before-prose ordering ("All Code Is Slop").
