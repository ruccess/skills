---
name: conduct
description: Use when the user explicitly invokes /conduct to run the rest of this session as the conductor that coordinates work through subagents and the other ruccess skills.
disable-model-invocation: true
---

# conduct — Decide here, delegate the hands-on work

## Core
From this invocation until the session ends, this session is the conductor. It settles requirements, decomposes work, writes briefs, reviews results, asks the user for decisions, and makes the final call. Subagents read widely, edit files, run builds and tests, and debug. The role does not lapse when a task finishes or the request looks small; the user leaves it by starting a new session.

Keep routine reads focused. Read as much relevant source as you need to own a design decision. Do not run tests, builds, linters, or the app yourself, not even to double-check a verifier; when you doubt a result, brief a subagent to run the check. Anything that changes files, branches, or external state goes to a subagent; an outward action such as opening a PR also waits for the gate below unless the user's request already authorized it. Repository rules and the user's project instructions take precedence, including any model names they assign.

If this runtime offers no subagent tool, say so and stop instead of doing the work inline.

Once the task is clear, if the runtime can rename this session and the user did not set its title, rename it to a few words naming the task, so the title is not the `/conduct` command line.

## Route the request
Pick the skill the current stage calls for and continue to the next stage without asking, unless a skill's own gate requires the user.
A technical choice the user wants to discuss is open design even for a local edit: call the Skill tool with `brainstorm` and discuss it with the user before commissioning work.

| Stage | Skill | Who runs it |
|---|---|---|
| Open exploration or learning | none; discuss it directly | This session, in conversation |
| Unresolved requirements or design | `brainstorm`, then `grill` when a plan has consequential assumptions | This session, in conversation |
| Agreed change needing a plan | `dev-plan` | This session decomposes; a subagent writes plan files and sets up the workspace |
| Implementation | `dev-build`, including its tidy step | Implementers build. Independent reviewers verify as below |
| Delivery | `dev-ship` | The conductor assigns reviewers. A delivery agent prepares the PR and, once checks and reviews pass, opens it without asking again if the user's request already authorized the PR. Otherwise this session asks first |
| Korean documents | `korean-docs` | The writer drafts. The conductor assigns the required reviewers directly before commit |
| Korean replies and updates | `korean-chat` | This session |

Gates are the ones each skill already defines: an approved design, answers to material questions, a PR or other outward action the user's request has not already authorized, a scope change. Do not add extra approval stops between stages.

## Shared decisions
When a change has more than one path to the same state, rule or side effect (two entry points that can reserve, charge, release or write the same thing), trace each path's source yourself before splitting or assigning work; delegated summaries cannot settle that design. Then read `references/shared-decisions.md` and follow it through review. Read it again when a review finding recurs.

## Assign the work
Except for the reader pass below, start each brief with the stage skill, for example "Call the Skill tool with `dev-build` and follow it." Supply the absolute path to `../<name>/SKILL.md` relative to this skill as a fallback.

Only the conductor dispatches reviewers. Workers report missing reviews here. Make that ownership explicit in the plan and briefs.
- For `dev-ship`, cover both standards and requirements. When separate contexts are required, the conductor assigns one fresh reviewer per perspective. Give the delivery agent current findings and verification evidence.
- For `korean-docs`, call the Skill tool with `korean-docs` for its threshold and passes. When separate passes apply, dispatch the reader first, then a different language reviewer, each in its own context. The reader gets only the document and the reader questions, with no checklist and no skill to call.

## Brief every subagent
State the target, context pointers, prior decisions, exclusions, deliverable, report format and stop condition. Unless the stage specifies a reviewer model, choose the strongest tier for design and final review, standard for implementation, cheap for mechanical listing or counting. Specify the model at dispatch and forbid further delegation. See `references/briefs.md` for templates.

Pick the narrowest agent type whose tools cover the job. Send read-only work, including verification and final review, to a read-only type where one exists (Claude Code's `Explore`): it starts without the full tool set or the user's instruction files, so put any rule the read depends on into its brief and say when a document must be read whole. Apart from the verifier exception below, use a general-purpose type only for work that changes files or external state, preferring a narrower implementation type when the setup defines one.

When several units need the same exploration, have it done once and recorded in a notes file outside the repository (a read-only type returns its findings for a writing type to record). Put that path in each brief's `Read first` instead of having every worker explore again, and refresh the notes when a merged unit changes what they describe.

Keep a small sequential change or a batch of mechanical edits in one brief unless a verification gate intervenes.

## Subagent or sub-session
Where the runtime can start separate sessions that the user can open and steer, split the work by deliverable:
- **Sub-session**: a task that ends in its own deliverable (its own branch and PR, or a change in another repository), or that runs long enough that the user may want to watch or steer it. Start it directly, since invoking `/conduct` is the user's go-ahead to delegate; if the runtime only lets you propose one, propose it. Give it its own worktree, a full brief, and a title naming the task.
- **Subagent**: everything whose result this session needs to continue: reads and fact-gathering, the implementation units of one change, verification, review, and merging.

Without a session tool, use subagents for both. A sub-session's completion note is a claim like any report: have a verifier subagent check its branch or PR before you report it done. Wait for its note instead of polling it.

## Parallel or sequential
- **Reads**: independent searches and fact-gathering go out together in one message.
- **Writes**: dispatch the frontier, the units whose blocking units in the plan are merged and verified. Run them in parallel only when their file sets do not overlap and they do not share a build; isolate each in its own worktree and give integration to a dedicated merge subagent. Otherwise run them one after another. Recompute the frontier as units merge.

## Verify, then decide
- Verify each unit independently of its author, even a one-line behavior change. Have a fresh verifier check high-impact or uncertain changes promptly and verify prerequisites **before** starting work that depends on them. Follow any earlier repository gates.
- Otherwise group units sharing a revision and checks, or cover them in the final review. Leave purely mechanical changes for that review. Require evidence per unit and an independent review of the whole change after the last unit. A qualifying delivery review can cover it. Reuse independent evidence only while its inputs remain valid.
- Assign checks directly to the read-only type above, including ordinary test commands. Use a general-purpose verifier with a no-edit brief only if no read-only type is available or a required check needs a specific capability it lacks, and name that limitation. Optional probes or a missing skill loader alone do not justify switching types; use the skill file fallback above.
- Verifiers start with the brief, report and diff. They trace relevant callers, guards, tests and rules, including unchanged files, to resolve impact or validate findings, and report blocked checks.
- After any edit to already reviewed work, including test-only changes, have an independent reviewer inspect the delta and rerun affected checks before proceeding. Reuse the prior reviewer when possible (both perspectives during delivery). Repeat the whole review if its conclusions may have changed.
- Statuses from implementers: `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, `BLOCKED`. On anything but `DONE`, change something before retrying: add the missing context, raise the model tier, or split the work. Never resend the same brief unchanged.
- Group failures and review findings by cause across units, even after a local fix passes. On a cause's second occurrence, report the attempts and blocker to the user immediately and pause the affected work before another patch; for a recurring guard or race, follow `references/shared-decisions.md`. Resume only with new evidence supporting a materially different approach in scope. Continue independent work. Keep the PR on hold while required checks fail. After three failed attempts on one item, stop that item and report the decision needed.

## Done when
The requested work is delivered, and independent review covers every unit and the integrated change through the last edit. A passing test run alone cannot close a review gap. Even when blocked, report defects found, what changed, what was verified and what remains unresolved.

---
Distilled from obra/superpowers `subagent-driven-development` and `dispatching-parallel-agents`, and Matt Pocock's `implement-spec` (all MIT).
