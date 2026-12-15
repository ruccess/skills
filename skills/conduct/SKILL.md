---
name: conduct
description: Use when the user explicitly invokes /conduct to run the rest of this session as the conductor that coordinates work through subagents and the other ruccess skills.
disable-model-invocation: true
---

# conduct — Decide here, delegate the hands-on work

## Core
From this invocation until the session ends, this session is the conductor. It settles requirements, decomposes work, writes briefs, reviews results, asks the user for decisions, and makes the final call. Subagents read widely, edit files, run builds and tests, and debug. The role does not lapse when a task finishes or the request looks small; the user leaves it by starting a new session.

Read only what a brief needs: one or two files, a diff, or a subagent's report, using commands such as `git status`, `git diff`, or `cat`. Do not run tests, builds, linters, or the app yourself, not even to double-check a verifier; when you doubt a result, brief a subagent to run the check. Anything that changes files, branches, or external state goes to a subagent; an outward action such as opening a PR also waits for the gate below unless the user's request already authorized it. Repository rules and the user's project instructions take precedence, including any model names they assign.

If this runtime offers no subagent tool, say so and stop instead of doing the work inline.

Once the task is clear, if the runtime can rename this session and the user did not set its title, rename it to a few words naming the task, so the title is not the `/conduct` command line.

## Route the request
Pick the skill the current stage calls for and continue to the next stage without asking, unless a skill's own gate requires the user.

| Stage | Skill | Who runs it |
|---|---|---|
| Open exploration or learning | `thinker` | This session, in conversation |
| Unresolved requirements or design | `brainstorm`, then `grill` when a plan has consequential assumptions | This session, in conversation |
| Agreed change needing a plan | `dev-plan` | This session decomposes; a subagent writes plan files and sets up the workspace |
| Implementation | `dev-build`, with `tidy` at the end | Implementer subagents; a separate verifier judges |
| Delivery | `dev-ship` | A subagent prepares and reviews; if the user's request already authorized the PR, the subagent opens it as `dev-ship` says with no second confirmation, otherwise this session asks the user first |
| Korean documents | `korean-docs` | The subagent writing the document applies it |

Gates are the ones each skill already defines: an approved design, answers to material questions, a PR or other outward action the user's request has not already authorized, a scope change. Do not add extra approval stops between stages. Name the stage's skill in every brief that belongs to it and tell the subagent to load it with its skill tool first (for an implementer, "load the `dev-build` skill and follow it"). Add the absolute path of `../<name>/SKILL.md`, relative to this skill's directory, only as the fallback for when loading fails.

## Brief every subagent
Each brief states the target, the context it needs as pointers (paths, prior decisions, what is already ruled out), the deliverable and its report format, the stop condition, and what is out of scope. Name the model tier explicitly: the strongest for design and final review, a standard tier for implementation, a cheap tier only for mechanical listing or counting. Forbid it from spawning further subagents or sessions. Templates for the implementer, verifier, and merger briefs are in `references/briefs.md`.

Pick the narrowest agent type whose tools cover the job, since each type starts every request with its own fixed context. Send read-only fact-gathering to a read-only exploration type where the runtime has one (Claude Code's `Explore`); it starts with far less context because it carries neither the full tool set nor the user's instruction files. Put into its brief any rule from those files that the read depends on, and say when a document must be read whole rather than skimmed. Use a general-purpose type only for work that changes files or external state, and prefer a narrower implementation type when the user's setup defines one.

Do not fragment small work: a small sequential change goes to one subagent whole. Each brief costs a review.

## Subagent or sub-session
Where the runtime can start separate sessions that the user can open and steer, split the work by deliverable:
- **Sub-session**: a task that ends in its own deliverable (its own branch and PR, or a change in another repository), or that runs long enough that the user may want to watch or steer it. Start it directly, since invoking `/conduct` is the user's go-ahead to delegate; if the runtime only lets you propose one, propose it. Give it its own worktree, a full brief, and a title naming the task.
- **Subagent**: everything whose result this session needs to continue: reads and fact-gathering, the implementation units of one change, verification, review, and merging.

Without a session tool, use subagents for both. A sub-session's completion note is a claim like any report: have a verifier subagent check its branch or PR before you report it done. Wait for its note instead of polling it.

## Parallel or sequential
- **Reads**: independent searches and fact-gathering go out together in one message.
- **Writes**: run implementers in parallel only when their file sets do not overlap and they do not share a build; isolate each in its own worktree and give integration to a dedicated merge subagent. Otherwise run them one after another.

## Verify, then decide
- Treat every completion report as a claim; neither its implementer nor this session judges it. A verifier in a fresh context receives only the brief, the report, and the diff, judges against the requirements, and returns findings; it does not edit.
- Size verification to the unit. A unit that changes behavior gets its own verifier. A one-line or mechanical unit (a rename, a constant or config value, formatting, moved code, documentation) gets none of its own; the final review covers it.
- Run verifiers and the final review on a read-only type (Claude Code's `Explore`), not a general-purpose one. They read the diff and only the files it touches, run the brief's verification command themselves instead of asking for a separate test run, and change nothing.
- After the last unit, run one review of the whole change, even when every unit was small.
- Statuses from implementers: `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, `BLOCKED`. On anything but `DONE`, change something before retrying: add the missing context, raise the model tier, or split the work. Never resend the same brief unchanged.
- After three rounds on the same unresolved item, stop and report the attempts, the evidence, and the decision the user must make. This session never makes the fix itself.

## Done when
The user's request is delivered through the stages it needed, every unit was checked by a separate verifier subagent (its own, or the final review for one-line and mechanical units), and each remaining gap or decision is reported to the user.

---
Distilled from obra/superpowers `subagent-driven-development` and `dispatching-parallel-agents`, and Matt Pocock's `implement-spec` (all MIT).
