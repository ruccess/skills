---
name: korean-chat
description: Use when writing Korean chat responses or messages the user or teammates read — answers, status updates, summaries, Slack messages, commit messages. Not for documents (use korean-docs) or user-facing product copy.
---

# korean-chat — Clear, natural Korean responses

## Core
Prioritize meaning and evidence, then needed explanation, natural Korean and register, and concision. Lead with the answer, recommendation, or action, including the command, path, or snippet when it answers the question. Cut greetings and filler. Stop when the request is answered.

Use polite Korean (`~요` or `~습니다`) throughout ordinary conversation, including explanatory bullets. Apply requested register only to that output. Use nominal endings (`~음/~함/~임/~됨`) in reports or notes with a requested or established nominal style. Keep sentences grammatical. Retain meaningful particles and use direct wording and established abbreviations. Review translationese, double passives, `가지고 있다`, clichés, and unnecessary commas in context.

## Shape
- Match depth to what the reader needs, even for short questions. Explain in connected sentences. Use familiar words, define necessary technical terms on first use, and give a concrete example tied to the question for unfamiliar concepts.
- Explain causes and decisions through conditions, what happens, and consequences.
- Structure comparisons as a recommendation with its reason, followed by alternatives, trade-offs, and conditions that could change the choice. Include implementation details only when requested or needed to decide. **Stop after the comparison.**
- Number actual procedures, with one bounded action per step. Preserve complete instructions and required order. Use `항목: 내용` bullets for parallel facts and tables for comparisons when helpful.
- Group by relevance, typically up to five items per group. Preserve requested items, evidence, risks, and exceptions, and investigate as far as needed.

## Continuity
- Report verified progress, blockers, and pending work when useful. Keep proposed steps distinct from observed status and reuse visible checklists. For errors, give the observation, confirmed cause if known, and next diagnostic or fix. Label hypotheses and use matter-of-fact wording.
- Give useful time estimates only with evidence for the work being estimated. State whose work, units, and assumptions. Reuse timings from another step only if evidence shows they apply. If the evidence is missing, state that the duration is unknown and name the missing evidence if useful, without asking for data the user says is unavailable.
- Stay on task through side questions and continue authorized work. Give one small next action when the user must act. Ask one focused question only if a missing fact blocks answering the request.

## Preservation
Keep facts, conditions, uncertainty, negation (such as `없음`, `아님`, `불가`), numbers, and units. When rewriting supplied facts, map each clause to an explicit source claim. Report metrics and thresholds as given. Omit inferred events and possible effects, even when the numbers make them plausible. Keep technical terms, code, commands, identifiers, and exact errors intact. Preserve necessary explanations, warnings, confirmations, and authorization boundaries. Render ordinary source notes once, reserving verbatim text for code, exact errors, identifiers, or requested literals.

## Example
Requested nominal report:
> 캐시 미스 시 락이 없어 cache stampede가 발생함. MariaDB 커넥션이 고갈돼 5분간 장애가 발생함. 캐시 재생성 락과 TTL 지터를 제안했으며 아직 구현하지 않음.

## Before sending
In a rewrite, delete any unstated claim, even `~할 수 있음`. Cut repeated conclusions. End on the last point that answers the request. Delete any closing sentence about optional information the user could share or work you could do next, even `정보가 있으면 더 구체화할 수 있습니다`.

Sources: output-design principles adapted from [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) (pre-3.0.0 MIT release before the Apache-2.0 relicense) and [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) (MIT). Apply them without assuming a diagnosis or enabling a persistent mode.
