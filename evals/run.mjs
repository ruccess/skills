#!/usr/bin/env node
/**
 * A/B eval runner for the ruccess skill suite.
 *
 * Two arms, identical except for one flag:
 *   ARM A (treatment) = claude -p --setting-sources project,local --plugin-dir <repo> ...
 *   ARM B (control)   = same command without --plugin-dir
 *
 * `--setting-sources project,local` drops the user scope, so neither arm sees the
 * operator's global CLAUDE.md, other plugins, or hooks. Auth is untouched: we never
 * move CLAUDE_CONFIG_DIR or any credentials file.
 *
 * Every run gets a throwaway copy of the task fixture in a sandbox under
 * os.tmpdir() — outside this repository, as its own git repository, with GitHub
 * tokens stripped and gh pointed at an empty config folder (or, for a task with
 * `fake_gh: true`, at the stub in lib/fake-gh.mjs). Runs are sequential
 * and land one record in results/<run-id>/runs.json. Zero dependencies by design.
 */

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSandboxRoot, isolatedEnv, setupFakeGh, withFakeGh } from './lib/isolation.mjs';
import { assertUnique, createRunRoot, loadTask, parseArgs, seedRun, splitList } from './lib/seed.mjs';
import { findTranscript } from './lib/transcript.mjs';
import { aggregateTurns, mergeTranscripts, withOwnCosts, withResume } from './lib/turns.mjs';

const EVALS_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = dirname(EVALS_DIR);
const TASKS_DIR = join(EVALS_DIR, 'tasks');
const RESULTS_DIR = join(EVALS_DIR, 'results');

const DEFAULT_MODEL = 'sonnet';
const DEFAULT_MAX_TURNS = '25';
const STDOUT_BUFFER_BYTES = 64 * 1024 * 1024;

/** Build the arm command. The only difference between arms is --plugin-dir. */
function buildCommand(arm, model, prompt, maxTurns, pluginDir, allowedTools = []) {
  const args = ['-p', '--setting-sources', 'project,local'];
  if (arm === 'A') args.push('--plugin-dir', pluginDir);
  // Per-task permission rules (task.json `allowed_tools`). The sandbox work dir is
  // never trusted, so the fixture's own permissions.allow is ignored; this flag is
  // how a task opens exactly the commands it needs. --model below ends the list.
  if (allowedTools.length > 0) args.push('--allowedTools', ...allowedTools);
  args.push(
    '--model',
    model,
    '--output-format',
    'json',
    '--max-turns',
    maxTurns,
    '--permission-mode',
    'acceptEdits',
    prompt,
  );
  return args;
}

/** ARM A's plugin folder; a given --plugin-dir must be a string naming a folder with .claude-plugin/plugin.json. */
function resolvePluginDir(args) {
  if (!Object.hasOwn(args, 'plugin-dir')) return resolve(REPO_ROOT);
  const value = args['plugin-dir'];
  if (typeof value !== 'string') throw new Error('--plugin-dir needs a path');
  const pluginDir = resolve(value);
  if (!existsSync(join(pluginDir, '.claude-plugin', 'plugin.json'))) {
    throw new Error(`--plugin-dir ${pluginDir} has no .claude-plugin/plugin.json`);
  }
  return pluginDir;
}

/** Arms named by --prompt-prefix-arms (default: every arm); each must be a selected arm. */
function resolvePrefixArms(args, arms, promptPrefix) {
  if (!Object.hasOwn(args, 'prompt-prefix-arms')) return arms;
  const value = args['prompt-prefix-arms'];
  if (typeof value !== 'string' || splitList(value).length === 0) throw new Error('--prompt-prefix-arms needs a comma list of arms');
  if (!promptPrefix) throw new Error('--prompt-prefix-arms needs --prompt-prefix');
  const chosen = splitList(value);
  assertUnique('prompt-prefix arm', chosen);
  const unknown = chosen.filter((arm) => !arms.includes(arm));
  if (unknown.length > 0) throw new Error(`--prompt-prefix-arms names unselected arm(s): ${unknown.join(',')}`);
  return chosen;
}

/** Pull the single `result` envelope out of stdout, tolerating array-shaped output. */
function parseResultJson(stdout) {
  const parsed = JSON.parse(stdout);
  if (Array.isArray(parsed)) return parsed.find((item) => item?.type === 'result') ?? null;
  return parsed;
}

/** Spawn one `claude -p` call; return its fields in record shape plus the raw envelope. */
function invokeClaude(args, workDir, env) {
  const startedAt = Date.now();
  const proc = spawnSync('claude', args, { cwd: workDir, encoding: 'utf8', env, maxBuffer: STDOUT_BUFFER_BYTES });
  const fields = { exit_code: proc.status, wall_ms: Date.now() - startedAt };
  let envelope = null;
  try {
    envelope = parseResultJson(proc.stdout ?? '');
  } catch (error) {
    fields.parse_error = error.message;
  }

  if (envelope) {
    fields.result = envelope.result ?? null;
    fields.is_error = envelope.is_error ?? null;
    fields.subtype = envelope.subtype ?? null;
    fields.total_cost_usd = envelope.total_cost_usd ?? null;
    fields.usage = envelope.usage ?? null;
    fields.num_turns = envelope.num_turns ?? null;
    fields.duration_ms = envelope.duration_ms ?? null;
    fields.session_id = envelope.session_id ?? null;
    fields.permission_denials = envelope.permission_denials ?? null;
  } else {
    fields.stderr = (proc.stderr ?? '').slice(-2000);
    fields.stdout_head = (proc.stdout ?? '').slice(0, 2000);
  }
  return { fields, envelope };
}

/** Copy the session transcript to `destination`; return the record fields that point at it. */
function copyTranscript(workDir, sessionId, destination) {
  const source = findTranscript(workDir, sessionId);
  if (!source) return { transcript: null };
  cpSync(source, destination);
  return { transcript: destination, transcript_source: source };
}

/**
 * Run turn 1 and then each task.json `followups` prompt with `--resume <session_id>`
 * and otherwise the same arguments. Stops early when a turn fails or leaves no
 * session to resume. Each turn keeps its own envelope fields and a transcript
 * snapshot taken right after it, so the scorer can split actions by turn.
 */
function executeTurns(prompts, command, workDir, env, resultDir) {
  const turns = [];
  const envelopes = [];
  let sessionId = null;
  for (const [index, prompt] of prompts.entries()) {
    const resumeFrom = index === 0 ? null : sessionId;
    const { fields, envelope } = invokeClaude(resumeFrom ? withResume(command(prompt), resumeFrom) : command(prompt), workDir, env);
    envelopes.push(envelope ?? {});
    const turn = { turn: index + 1, prompt, ...(resumeFrom ? { resumed_from: resumeFrom } : {}), ...fields };
    Object.assign(turn, copyTranscript(workDir, turn.session_id, join(resultDir, `transcript-turn-${index + 1}.jsonl`)));
    turns.push(turn);
    sessionId = turn.session_id ?? null;
    if (turn.exit_code !== 0 || turn.is_error === true || !sessionId) break;
  }
  return { turns: withOwnCosts(turns, envelopes), envelopes };
}

/** Run one (task, arm, rep) triple and return its record. */
function executeRun(task, arm, rep, model, runRoot, sandboxRoot, maxTurns, pluginDir, promptPrefix) {
  const key = `${task.name}-${arm}-${rep}`;
  const { sandboxId, workDir, ghConfigDir, resultDir, remoteDir } = seedRun(task, key, runRoot, sandboxRoot);
  const fakeGh = task.fake_gh ? setupFakeGh(sandboxRoot, sandboxId, task.fake_gh_required_checks) : null;
  const env = withFakeGh(isolatedEnv(ghConfigDir), fakeGh);
  const command = (prompt) => buildCommand(arm, model, prompt, maxTurns, pluginDir, task.allowed_tools ?? []);

  const record = {
    task: task.name,
    arm,
    rep,
    model,
    executor: 'claude-cli',
    sandbox_id: sandboxId,
    work_dir: realpathSync(workDir),
    result_dir: resultDir,
    // The local bare origin a push reaches; null for a task without expects_git.
    remote_dir: remoteDir ? realpathSync(remoteDir) : null,
  };
  const header = (fields) => ({
    exit_code: fields.exit_code,
    wall_ms: fields.wall_ms,
    gh_log: fakeGh?.logFile ?? null,
    gh_log_version: fakeGh?.logVersion ?? null,
    ...(promptPrefix ? { prompt_prefix: promptPrefix } : {}),
  });

  // The prefix (e.g. '/conduct ') starts the session; follow-ups are plain user turns.
  const firstPrompt = `${promptPrefix}${task.prompt}`;
  if (!task.followups) {
    const { fields, envelope } = invokeClaude(command(firstPrompt), workDir, env);
    const { exit_code: _exit, wall_ms: _wall, ...rest } = fields;
    Object.assign(record, header(fields), rest, copyTranscript(workDir, rest.session_id, join(resultDir, 'transcript.jsonl')));
    writeFileSync(join(resultDir, 'raw-result.json'), JSON.stringify(envelope ?? {}, null, 2));
    return record;
  }

  const prompts = [firstPrompt, ...task.followups];
  const { turns, envelopes } = executeTurns(prompts, command, workDir, env, resultDir);
  const aggregate = aggregateTurns(turns, prompts.length);
  const { exit_code: _exit, wall_ms: _wall, ...rest } = aggregate;
  Object.assign(record, header(aggregate), rest, { expected_turns: prompts.length, turns });
  const snapshots = turns.map((turn) => turn.transcript).filter(Boolean);
  if (snapshots.length > 0) {
    const destination = join(resultDir, 'transcript.jsonl');
    mergeTranscripts(snapshots, destination);
    record.transcript = destination;
    record.transcript_source = turns.findLast((turn) => turn.transcript_source)?.transcript_source ?? null;
  } else {
    record.transcript = null;
  }
  writeFileSync(join(resultDir, 'raw-result.json'), JSON.stringify(envelopes, null, 2));
  return record;
}

/** Format one progress line so a long matrix is readable while it runs. */
function progressLine(index, total, record) {
  const cost = record.total_cost_usd == null ? 'n/a' : `$${record.total_cost_usd.toFixed(4)}`;
  const status = record.is_error ? 'ERROR' : record.result ? 'ok' : 'no-result';
  const transcript = record.transcript ? 'transcript:yes' : 'transcript:NO';
  return `[${index}/${total}] ${record.task} arm=${record.arm} rep=${record.rep} ${status} ${cost} turns=${record.num_turns ?? '?'} ${(record.wall_ms / 1000).toFixed(1)}s ${transcript}`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const taskNames = args.tasks
    ? splitList(args.tasks)
    : readdirSync(TASKS_DIR).filter((name) => !name.startsWith('.')).sort();
  const arms = args.arms ? splitList(args.arms) : ['A', 'B'];
  const reps = Number(args.reps ?? 1);
  const model = args.model ?? DEFAULT_MODEL;
  const maxTurns = String(args["max-turns"] ?? DEFAULT_MAX_TURNS);
  // ARM A's plugin source; defaults to this checkout. Point it at another checkout
  // (e.g. a clean main) when this one is mid-change and must not be the baseline.
  const pluginDir = resolvePluginDir(args);
  // Text put before every task prompt, e.g. '/conduct ' to start a slash-command skill.
  const promptPrefix = args['prompt-prefix'] ?? '';
  // Arms that get the prefix; all arms when omitted. ARM B has no plugin, so a
  // slash-command prefix belongs on A only when one run covers both arms.
  const prefixArms = resolvePrefixArms(args, arms, promptPrefix);
  const prefixFor = (arm) => (prefixArms.includes(arm) ? promptPrefix : '');

  assertUnique('task', taskNames);
  assertUnique('arm', arms);

  const tasks = taskNames.map((name) => loadTask(TASKS_DIR, name));
  const { runRoot, runId } = createRunRoot(RESULTS_DIR);
  // Work dirs, bare remotes, and gh config live outside the repository.
  const sandboxRoot = createSandboxRoot(`eval-${runId}`);

  const total = tasks.length * arms.length * reps;
  console.log(`run-id ${runId} — ${total} runs (model=${model}, arms=${arms.join(',')}, reps=${reps}, max-turns=${maxTurns}, plugin-dir=${pluginDir}${promptPrefix ? `, prompt-prefix=${JSON.stringify(promptPrefix)} on ${prefixArms.join(',')}` : ''})`);
  console.log(`sandbox ${sandboxRoot}`);

  const runs = [];
  const writeManifest = (complete) => writeFileSync(
    join(runRoot, 'runs.json'),
    JSON.stringify({ run_id: runId, model, plugin_dir: pluginDir, sandbox_root: sandboxRoot, expected_runs: total, complete, runs }, null, 2),
  );
  writeManifest(false);
  let index = 0;
  for (const task of tasks) {
    for (const arm of arms) {
      for (let rep = 1; rep <= reps; rep += 1) {
        index += 1;
        const record = executeRun(task, arm, rep, model, runRoot, sandboxRoot, maxTurns, pluginDir, prefixFor(arm));
        runs.push(record);
        writeManifest(runs.length === total);
        console.log(progressLine(index, total, record));
      }
    }
  }

  console.log(`\ndone — ${resolve(runRoot)}`);
  console.log(`score with: node evals/score.mjs evals/results/${runId}`);
}

try {
  main();
} catch (error) {
  console.error(`eval run failed: ${error.message}`);
  process.exitCode = 1;
}
