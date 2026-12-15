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
Treat any technical choice the user wants to discuss as unresolved design until discussed, even for a local edit.

| Stage | Skill | Who runs it |
|---|---|---|
| Open exploration or learning | `thinker` | This session, in conversation |
| Unresolved requirements or design | `brainstorm`, then `grill` when a plan has consequential assumptions | This session, in conversation |
| Agreed change needing a plan | `dev-plan` | This session decomposes; a subagent writes plan files and sets up the workspace |
| Implementation | `dev-build`, then `tidy` | Implementers build. Independent reviewers verify as below |
| Delivery | `dev-ship` | The conductor assigns reviewers. A delivery agent prepares the PR and, once checks and reviews pass, opens it without asking again if the user's request already authorized the PR. Otherwise this session asks first |
| Korean documents | `korean-docs` | The writer drafts. The conductor assigns the required reviewers directly before commit |
| Korean replies and updates | `korean-chat` | This session |

Gates are the ones each skill already defines: an approved design, answers to material questions, a PR or other outward action the user's request has not already authorized, a scope change. Do not add extra approval stops between stages.

## Own the design before splitting work
When a change involves multiple paths to the same state, rule or side effect, personally trace the relevant source from each entry point through the decision to its effect. Delegated searches locate the code. Summaries alone cannot settle the design. Before splitting or assigning implementation, identify which component owns each decision, how the paths reach it and what must hold under overlap, retries or failure. Reuse a sound existing design. Resolve material gaps with the user.

Carry that decision and a scenario spanning the paths into the plan and affected briefs. If a worker would have to bypass or duplicate the decision, pause that work and resolve the conflict here. Have an independent reviewer trace the integrated paths, including unchanged ones, for bypasses, competing owners and duplicated decisions. Require evidence for the scenario and a separate design verdict in the whole-change review. A local edit needs no extra design step.

## Assign the work

Except for the reader pass below, start each brief with the stage skill. For example, "Load the `dev-build` skill with your skill tool and follow it." Supply the absolute path to `../<name>/SKILL.md` relative to this skill as a fallback.

Only the conductor dispatches reviewers. Workers report missing reviews here. Make that ownership explicit in the plan and briefs.
- For `dev-ship`, cover both standards and requirements. When separate contexts are required, the conductor assigns one fresh reviewer per perspective. Give the delivery agent current findings and verification evidence.
- For `korean-docs`, follow its inline threshold and pass order. When separate passes apply, the conductor assigns the reader first, then a different language reviewer. Give the reader only the document and reader questions, without the checklist or skill-loading instruction.

## Brief every subagent
State the target, context pointers, prior decisions, exclusions, deliverable, report format and stop condition. Unless the stage specifies a reviewer model, choose the strongest tier for design and final review, standard for implementation, cheap for mechanical listing or counting. Specify the model at dispatch and forbid further delegation. See `references/briefs.md` for templates.

Pick the narrowest agent type whose tools cover the job, since each type starts every request with its own fixed context. Send read-only fact-gathering to a read-only exploration type where the runtime has one (Claude Code's `Explore`); it starts with far less context because it carries neither the full tool set nor the user's instruction files. Put into its brief any rule from those files that the read depends on, and say when a document must be read whole rather than skimmed. Use a general-purpose type only for work that changes files or external state, and prefer a narrower implementation type when the user's setup defines one.

Keep a small sequential change or a batch of mechanical edits in one brief unless a verification gate intervenes. Consider startup cost for optional investigations, while keeping execution delegated.

## Subagent or sub-session
Where the runtime can start separate sessions that the user can open and steer, split the work by deliverable:
- **Sub-session**: a task that ends in its own deliverable (its own branch and PR, or a change in another repository), or that runs long enough that the user may want to watch or steer it. Start it directly, since invoking `/conduct` is the user's go-ahead to delegate; if the runtime only lets you propose one, propose it. Give it its own worktree, a full brief, and a title naming the task.
- **Subagent**: everything whose result this session needs to continue: reads and fact-gathering, the implementation units of one change, verification, review, and merging.

Without a session tool, use subagents for both. A sub-session's completion note is a claim like any report: have a verifier subagent check its branch or PR before you report it done. Wait for its note instead of polling it.

## Parallel or sequential
- **Reads**: independent searches and fact-gathering go out together in one message.
- **Writes**: run implementers in parallel only when their file sets do not overlap and they do not share a build; isolate each in its own worktree and give integration to a dedicated merge subagent. Otherwise run them one after another.

## Verify, then decide
- Verify each unit independently of its author, even a one-line behavior change. Have a fresh verifier check high-impact or uncertain changes promptly and verify prerequisites **before** starting work that depends on them. Follow any earlier repository gates.
- Otherwise group units sharing a revision and checks, or cover them in the final review. Leave purely mechanical changes for that review. Require evidence per unit and an independent review of the whole change after the last unit. A qualifying delivery review can cover it. Reuse independent evidence only while its inputs remain valid.
- Choose the narrowest read-only type capable of the checks (e.g. `Explore`). If necessary, give a capable agent a no-edit brief. Verifiers start with the brief, report and diff. They trace relevant callers, guards, tests and rules, including unchanged files, to resolve impact or validate findings. Have them run assigned checks directly and report blocked checks.
- Statuses from implementers: `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, `BLOCKED`. On anything but `DONE`, change something before retrying: add the missing context, raise the model tier, or split the work. Never resend the same brief unchanged.
- Group failures and review findings by cause across units, even after a local fix passes. On the second occurrence, immediately report the attempts and blocker to the user and pause affected work before another patch. For recurring guards or races, recheck ownership across paths, update the design and briefs as needed and require a cross-path check. Resume only with new evidence supporting a materially different approach in scope. Continue independent work. Keep the PR on hold while required checks fail. After three failed attempts on one item, stop that item and report the decision needed.

## Done when
The requested work is delivered, every unit has independent verification and the integrated change was reviewed. Even when blocked, report defects found, what changed, what was verified and what remains unresolved.

---
Distilled from obra/superpowers `subagent-driven-development` and `dispatching-parallel-agents`, and Matt Pocock's `implement-spec` (all MIT).
