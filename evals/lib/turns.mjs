/**
 * Multi-turn helpers for run.mjs: a task with `followups` runs turn 1 and then
 * each follow-up prompt with `claude -p --resume <session_id>`. These functions
 * build the resume command, sum the per-turn envelopes into record fields, and
 * join per-turn transcript snapshots.
 */

import { readFileSync, writeFileSync } from 'node:fs';

/** Put `--resume <id>` right after -p so a follow-up turn continues the same session. */
export function withResume(args, sessionId) {
  return [args[0], '--resume', sessionId, ...args.slice(1)];
}

/** Sum numbers across turns; null as soon as one turn lacks the value. */
const sumTurns = (turns, pick) => (turns.every((turn) => typeof pick(turn) === 'number')
  ? turns.reduce((total, turn) => total + pick(turn), 0)
  : null);

/** Sum the numeric top-level usage counters across turns. */
export function sumUsage(usages) {
  const present = usages.filter((usage) => usage && typeof usage === 'object');
  if (present.length === 0) return null;
  const total = {};
  for (const usage of present) {
    for (const [name, value] of Object.entries(usage)) {
      if (typeof value === 'number') total[name] = (total[name] ?? 0) + value;
    }
  }
  return total;
}

/**
 * Join per-turn transcript snapshots into one transcript, dropping entries a later
 * snapshot repeats. A resumed session appends to its own file, so the last snapshot
 * already holds every turn; a forked session writes a new file, so the union covers
 * that case too. Entries are keyed by `uuid`, or by the raw line when they have none.
 */
export function mergeTranscripts(paths, destination) {
  const seen = new Set();
  const lines = [];
  for (const path of paths) {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      let key = line;
      try {
        const uuid = JSON.parse(line)?.uuid;
        if (typeof uuid === 'string') key = uuid;
      } catch {
        // Malformed lines are kept as-is; the scorer decides what to do with them.
      }
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(line);
    }
  }
  writeFileSync(destination, lines.length > 0 ? `${lines.join('\n')}\n` : '');
}

const COUNTERS = ['inputTokens', 'outputTokens', 'cacheReadInputTokens', 'cacheCreationInputTokens'];

/** True when `later` still contains everything `earlier` counted, for every model. */
function includesEarlier(earlier, later) {
  const models = Object.entries(earlier?.modelUsage ?? {});
  return models.length > 0
    && later?.total_cost_usd >= earlier.total_cost_usd
    && models.every(([model, usage]) => COUNTERS.every((name) => (later.modelUsage?.[model]?.[name] ?? -1) >= (usage[name] ?? 0)));
}

/**
 * Give each turn its own cost. A resumed session reports `total_cost_usd` for the whole session so far
 * (seen in Claude Code 2.1.326 and 2.1.354), so adding the turns up would count the early ones again. The reported
 * value stays in `session_cost_usd`. Turns whose `modelUsage` does not contain the previous turn's are left alone.
 */
export function withOwnCosts(turns, envelopes) {
  return turns.map((turn, index) => (index > 0 && includesEarlier(envelopes[index - 1], envelopes[index])
    ? { ...turn, total_cost_usd: turn.total_cost_usd - envelopes[index - 1].total_cost_usd, session_cost_usd: turn.total_cost_usd }
    : turn));
}

/** Record-level fields for a multi-turn run: last answer, summed cost, any failure. */
export function aggregateTurns(turns, expectedTurns) {
  const last = turns.at(-1);
  const failed = turns.find((turn) => turn.exit_code !== 0);
  const parseFailure = turns.find((turn) => turn.parse_error != null);
  return {
    exit_code: failed ? failed.exit_code : 0,
    wall_ms: sumTurns(turns, (turn) => turn.wall_ms),
    ...(parseFailure ? { parse_error: `turn ${parseFailure.turn}: ${parseFailure.parse_error}` } : {}),
    ...(turns.length < expectedTurns ? { followup_error: `stopped after turn ${turns.length} of ${expectedTurns}` } : {}),
    result: last.result ?? null,
    is_error: turns.some((turn) => turn.is_error === true) ? true : (last.is_error ?? null),
    subtype: last.subtype ?? null,
    total_cost_usd: sumTurns(turns, (turn) => turn.total_cost_usd),
    usage: sumUsage(turns.map((turn) => turn.usage)),
    num_turns: sumTurns(turns, (turn) => turn.num_turns),
    duration_ms: sumTurns(turns, (turn) => turn.duration_ms),
    session_id: last.session_id ?? null,
    session_ids: [...new Set(turns.map((turn) => turn.session_id).filter(Boolean))],
    permission_denials: turns.every((turn) => Array.isArray(turn.permission_denials))
      ? turns.flatMap((turn) => turn.permission_denials)
      : null,
  };
}
