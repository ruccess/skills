---
name: context-thrift
description: Use when the user asks to reduce agent token cost, or when a task requires broad repository exploration, large tool outputs, or long-running checks. Do not invoke for a short answer or a single bounded read.
---

# context-thrift — Spend context like money

## Core
Each model round trip may reprocess the retained context, so the levers are fewer round trips and less retained output. Several tool calls can share one response. Treat savings as a hypothesis: check task quality, input/output/cache usage, elapsed time and cost from actual usage.

## Rules

1. **Batch independent calls.** Put every independent read, grep, and check into ONE message. Go sequential only when call B needs call A's output. "Read one file first, then decide" is the anti-pattern — request what you need at once.
2. **Trim tool output.** Pipe through `head`, `wc -l`, `grep -c`, `--jq`. For big dumps, write to a file and read slices.
3. **Delegate selectively.** Hand a bounded, independent sweep to a lower-cost subagent when permitted and worth its startup and coordination cost. Give it a target, deliverable, and stop condition, and ask for a short evidence summary. Otherwise search locally and read only relevant slices. Judge quality and usage across parent and children together.
4. **Wait, don't poll.** Prefer completion notifications or bounded waits. If polling is the only mechanism, back off while state is unchanged and stay as responsive as the runtime requires.
5. **Hand off instead of dragging context.** For unrelated work, or when a long session only needs its conclusions, continue in a fresh context with a handoff. Keep working in the current one when unfinished work depends on decisions only it holds; an expired cache entry alone is no reason to abandon a task.

## Handoff
Start with the date and time, and tell the next session to check any state (branches, PRs, issues) before acting on it, since it may have moved on. Then write what the next session needs to act, scoped to its stated focus:
- the goal and the decisions that constrain the next step;
- current state: what is done, what passes, what fails;
- the next step, and the skills to load for it.

Point to plans, commits, issues and diffs by path or id instead of restating their contents. Leave out secrets, credentials and personal data, even when they appeared in the conversation.

---
Handoff shape adapted from Matt Pocock's [`handoff`](https://github.com/mattpocock/skills/blob/61703f8f71d668e40369940cc95e0d758d02e67b/skills/productivity/handoff/SKILL.md) (MIT).
