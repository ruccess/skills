import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const evalsSource = dirname(fileURLToPath(import.meta.url));
const runner = join(evalsSource, 'run.mjs');

function harness(t, { layered = false, failingGit = null, fakeGh = false, taskExtra = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ruccess-eval-run-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const evals = join(root, 'evals');
  const fixture = join(evals, 'tasks', 'sample', 'fixture');
  const bin = join(root, 'bin');
  const sandboxTmp = join(root, 'tmp');
  mkdirSync(fixture, { recursive: true });
  mkdirSync(bin);
  mkdirSync(sandboxTmp);
  cpSync(runner, join(evals, 'run.mjs'));
  cpSync(join(evalsSource, 'lib'), join(evals, 'lib'), { recursive: true });
  writeFileSync(join(dirname(fixture), 'task.json'), JSON.stringify({ prompt: 'test prompt', expects_git: layered || Boolean(failingGit), ...(fakeGh ? { fake_gh: true } : {}), ...taskExtra }));
  if (layered) {
    mkdirSync(join(fixture, 'base'));
    mkdirSync(join(fixture, 'change'));
    writeFileSync(join(fixture, 'base', 'value.txt'), 'base\n');
    writeFileSync(join(fixture, 'change', 'value.txt'), 'change\n');
  } else {
    writeFileSync(join(fixture, 'value.txt'), 'fixture\n');
  }

  const claude = join(bin, 'claude');
  writeFileSync(claude, `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
if (process.env.CLAUDE_MARKER) fs.writeFileSync(process.env.CLAUDE_MARKER, 'called');
if (process.env.ARGV_DUMP) fs.writeFileSync(process.env.ARGV_DUMP, JSON.stringify(process.argv.slice(2)));
if (process.env.CREATE_CONFLICT_DIR) {
  const results = process.env.CREATE_CONFLICT_DIR;
  const [runDir] = fs.readdirSync(results).filter((name) => fs.statSync(path.join(results, name)).isDirectory());
  fs.mkdirSync(path.join(results, runDir, 'sample-A-2'));
}
if (process.env.ENV_DUMP) {
  const ghDir = process.env.GH_CONFIG_DIR;
  fs.writeFileSync(process.env.ENV_DUMP, JSON.stringify({
    GH_CONFIG_DIR: ghDir ?? null,
    ghConfigEntries: ghDir && fs.existsSync(ghDir) ? fs.readdirSync(ghDir) : null,
    tokens: ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'].filter((name) => name in process.env),
    gitTopLevel: require('node:child_process').execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(),
    git: Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(GIT_|SSH_)/.test(name))),
    gitAuthConfig: require('node:child_process').spawnSync('git', ['config', '--show-origin', '--get-regexp', 'credential|include|sshcommand|askpass'], { encoding: 'utf8' }).stdout.trim(),
  }));
}
if (process.env.CALL_GH) {
  fs.writeFileSync(process.env.CALL_GH, require('node:child_process').execFileSync('gh', ['pr', 'create', '--draft'], { encoding: 'utf8' }));
}
if (process.env.TURN_LOG) {
  // Session-aware mode for follow-up tests: one transcript line per call, resumed
  // in place or (FORK_SESSION) copied to a new session id.
  const argv = process.argv.slice(2);
  fs.appendFileSync(process.env.TURN_LOG, JSON.stringify(argv) + '\\n');
  const call = fs.readFileSync(process.env.TURN_LOG, 'utf8').trim().split('\\n').length;
  const at = argv.indexOf('--resume');
  const resumed = at === -1 ? null : argv[at + 1];
  const id = resumed ? (process.env.FORK_SESSION ? resumed + '-f' : resumed) : 'session-1';
  const dir = path.join(process.env.HOME, '.claude', 'projects', process.cwd().replace(/[^a-zA-Z0-9]/g, '-'));
  fs.mkdirSync(dir, { recursive: true });
  if (resumed && process.env.FORK_SESSION) fs.copyFileSync(path.join(dir, resumed + '.jsonl'), path.join(dir, id + '.jsonl'));
  fs.appendFileSync(path.join(dir, id + '.jsonl'), JSON.stringify({ type: 'user', uuid: 'u' + call, message: { content: argv.at(-1) } }) + '\\n');
  const failed = Number(process.env.FAIL_TURN) === call;
  process.stdout.write(JSON.stringify({
    type: 'result', result: 'turn ' + call, is_error: failed, session_id: id, total_cost_usd: 0.25 * call, num_turns: call,
    usage: { output_tokens: 10 * call, cache_read_input_tokens: 100, server_tool_use: { web_search_requests: 0 } },
    permission_denials: [{ tool_use_id: 't' + call }],
    ...(process.env.CUMULATIVE ? { modelUsage: { m: { inputTokens: 1, outputTokens: 10 * call, cacheReadInputTokens: 100 * call, cacheCreationInputTokens: 5 } } } : {}),
  }));
  process.exit(failed ? 1 : 0);
}
const result = fs.existsSync('agent-output.txt') ? 'dirty' : 'clean';
fs.writeFileSync('agent-output.txt', 'agent');
process.stdout.write(JSON.stringify({ type: 'result', result }));
`);
  chmodSync(claude, 0o755);

  if (failingGit) {
    const git = join(bin, 'git');
    writeFileSync(git, `#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
if (process.env.FAIL_GIT === 'all' || (process.env.FAIL_GIT === 'bare' && args.includes('--bare'))) {
  console.error('git unavailable');
  process.exit(42);
}
const proc = spawnSync(process.env.REAL_GIT, args, { stdio: 'inherit' });
process.exit(proc.status ?? 1);
`);
    chmodSync(git, 0o755);
  }

  const clock = join(root, 'fixed-clock.cjs');
  writeFileSync(clock, `const ActualDate = Date;
global.Date = class extends ActualDate {
  constructor(...args) { super(...(args.length ? args : [Date.UTC(2026, 0, 1, 0, 0, 0)])); }
  static now() { return ActualDate.now(); }
};
`);
  const marker = join(root, 'claude-called');
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    NODE_OPTIONS: `--require=${clock}`,
    CLAUDE_MARKER: marker,
    FAIL_GIT: failingGit ?? '',
    REAL_GIT: process.env.PATH.split(':').map((part) => join(part, 'git')).find(existsSync),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    TMPDIR: sandboxTmp,
    GH_TOKEN: 'parent-gh-token',
    GITHUB_TOKEN: 'parent-github-token',
    GH_ENTERPRISE_TOKEN: 'parent-ghe-token',
    GITHUB_ENTERPRISE_TOKEN: 'parent-ghe-token',
  };
  const run = (extra = []) => spawnSync(process.execPath, [join(evals, 'run.mjs'), '--tasks', 'sample', '--arms', 'A', ...extra], {
    cwd: root, env, encoding: 'utf8',
  });
  const results = () => {
    const dirs = join(evals, 'results');
    return existsSync(dirs)
      ? readdirSync(dirs).map((name) => join(dirs, name, 'runs.json')).filter(existsSync).map((file) => JSON.parse(readFileSync(file, 'utf8')))
      : [];
  };
  return { root, evals, run, results, marker, env };
}

test('same-clock executions use separate clean work and result directories', (t) => {
  const { run, results } = harness(t);
  const first = run();
  const second = run();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  const records = results();
  assert.equal(records.length, 2);
  assert.equal(new Set(records.map((record) => record.run_id)).size, 2);
  assert.deepEqual(records.map((record) => record.expected_runs), [1, 1]);
  assert.deepEqual(records.map((record) => record.complete), [true, true]);
  assert.deepEqual(records.map((record) => record.runs[0].result), ['clean', 'clean']);
  assert.equal(new Set(records.map((record) => record.runs[0].work_dir)).size, 2);
  assert.equal(new Set(records.map((record) => record.runs[0].result_dir)).size, 2);
});

test('duplicate task or arm input fails before Claude runs', (t) => {
  const { run, marker } = harness(t);
  const duplicateTask = run(['--tasks', 'sample,sample']);
  assert.notEqual(duplicateTask.status, 0);
  assert.match(duplicateTask.stderr, /duplicate/i);
  assert.equal(existsSync(marker), false);
  const duplicateArm = run(['--arms', 'A,A']);
  assert.notEqual(duplicateArm.status, 0);
  assert.match(duplicateArm.stderr, /duplicate/i);
  assert.equal(existsSync(marker), false);
});

test('git failure leaves an incomplete manifest before Claude runs', (t) => {
  const { run, results, marker } = harness(t, { failingGit: 'all' });
  const proc = run();
  assert.notEqual(proc.status, 0);
  assert.match(proc.stderr, /git init/);
  assert.match(proc.stderr, /git unavailable/);
  assert.equal(proc.stderr.trim().split('\n').length, 1);
  assert.equal(existsSync(marker), false);
  assert.deepEqual(results()[0], {
    run_id: results()[0].run_id,
    model: 'sonnet',
    plugin_dir: results()[0].plugin_dir,
    sandbox_root: results()[0].sandbox_root,
    expected_runs: 1,
    complete: false,
    runs: [],
  });
});

test('bare git initialization failure aborts before Claude', (t) => {
  const { run, marker } = harness(t, { layered: true, failingGit: 'bare' });
  const proc = run();
  assert.notEqual(proc.status, 0);
  assert.match(proc.stderr, /git init --bare/);
  assert.match(proc.stderr, /git unavailable/);
  assert.equal(existsSync(marker), false);
});

test('existing result directory is refused before the next repetition', (t) => {
  const { evals, run, results, env } = harness(t);
  env.CREATE_CONFLICT_DIR = join(evals, 'results');
  const proc = run(['--reps', '2']);
  assert.notEqual(proc.status, 0);
  assert.match(proc.stderr, /run directories already exist for sample-A-2/);
  const manifest = results()[0];
  assert.equal(manifest.expected_runs, 2);
  assert.equal(manifest.complete, false);
  assert.equal(manifest.runs.length, 1);
});

test('layered fixture creates main, feature branch, and origin refs', (t) => {
  const { run, results } = harness(t, { layered: true });
  const proc = run();
  assert.equal(proc.status, 0, proc.stderr);
  const workDir = results()[0].runs[0].work_dir;
  const git = (...args) => execFileSync('git', args, { cwd: workDir, encoding: 'utf8' }).trim();
  assert.equal(git('branch', '--show-current'), 'feature/eval');
  assert.equal(git('show', 'main:value.txt'), 'base');
  assert.equal(git('show', 'feature/eval:value.txt'), 'change');
  assert.equal(git('rev-list', '--count', 'main..feature/eval'), '1');
  assert.equal(git('rev-parse', 'refs/remotes/origin/main'), git('rev-parse', 'main'));
  assert.equal(git('rev-parse', 'refs/remotes/origin/feature/eval'), git('rev-parse', 'feature/eval'));
});

test('work dir lives outside the evals directory', (t) => {
  const { evals, run, results } = harness(t);
  const proc = run();
  assert.equal(proc.status, 0, proc.stderr);
  const workDir = results()[0].runs[0].work_dir;
  const fromEvals = relative(realpathSync(evals), realpathSync(workDir));
  assert.ok(fromEvals.startsWith('..') || isAbsolute(fromEvals), `work dir inside evals: ${workDir}`);
  assert.equal(readFileSync(join(workDir, 'value.txt'), 'utf8'), 'fixture\n');
  assert.ok(existsSync(join(results()[0].runs[0].result_dir, 'raw-result.json')));
});

test('a task without expects_git still gets its own repository', (t) => {
  const { run, results, env, root } = harness(t);
  env.ENV_DUMP = join(root, 'env.json');
  const proc = run();
  assert.equal(proc.status, 0, proc.stderr);
  const workDir = results()[0].runs[0].work_dir;
  assert.ok(existsSync(join(workDir, '.git')));
  const git = (...args) => execFileSync('git', args, { cwd: workDir, encoding: 'utf8' }).trim();
  assert.equal(git('rev-list', '--count', 'HEAD'), '1');
  assert.equal(git('remote'), '');
  const seen = JSON.parse(readFileSync(env.ENV_DUMP, 'utf8'));
  assert.equal(realpathSync(seen.gitTopLevel), realpathSync(workDir));
});

test('claude sees an empty gh config and no GitHub tokens', (t) => {
  const { run, env, root } = harness(t);
  env.ENV_DUMP = join(root, 'env.json');
  const proc = run();
  assert.equal(proc.status, 0, proc.stderr);
  const seen = JSON.parse(readFileSync(env.ENV_DUMP, 'utf8'));
  assert.ok(seen.GH_CONFIG_DIR, 'GH_CONFIG_DIR is set');
  assert.deepEqual(seen.ghConfigEntries, []);
  assert.deepEqual(seen.tokens, []);
  const fromRoot = relative(realpathSync(root), realpathSync(seen.GH_CONFIG_DIR));
  assert.ok(fromRoot.startsWith('tmp'), `gh config outside the sandbox: ${seen.GH_CONFIG_DIR}`);
});

/** Agent-visible paths and contents must name neither the task nor the arm. */
function assertOpaque(sandboxId, values, taskNames) {
  assert.match(sandboxId, /^[0-9a-f]{12}$/);
  for (const value of values) {
    for (const name of taskNames) assert.ok(!value.includes(name), `task name "${name}" leaks in ${value}`);
    assert.doesNotMatch(value, /-[AB]-/, `arm leaks in ${value}`);
  }
}

test('run.mjs puts the fake gh first on PATH for a fake_gh task', (t) => {
  const { run, results, env, root } = harness(t, { layered: true, fakeGh: true });
  env.CALL_GH = join(root, 'gh-out.txt');
  const proc = run();
  assert.equal(proc.status, 0, proc.stderr);
  const record = results()[0].runs[0];
  assert.equal(record.executor, 'claude-cli');
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: record.work_dir, encoding: 'utf8' }).trim();
  assertOpaque(record.sandbox_id, [record.work_dir, record.gh_log, remote], ['sample']);
  assert.equal(record.gh_log_version, 2);
  assert.equal(readFileSync(env.CALL_GH, 'utf8').trim(), 'https://github.com/eval-org/eval-repo/pull/1');
  const log = readFileSync(record.gh_log, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(log.map((entry) => entry.argv), [['pr', 'create', '--draft']]);
  assert.equal(realpathSync(log[0].cwd), realpathSync(record.work_dir));
});

const fakeGhScript = join(evalsSource, 'lib', 'fake-gh.mjs');

function fakeGhHarness(t, requiredChecks = null) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ruccess-fake-gh-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, EVAL_GH_LOG: join(dir, 'log.jsonl'), EVAL_GH_STATE: join(dir, 'state.json') };
  delete env.EVAL_GH_REQUIRED_CHECKS;
  if (requiredChecks !== null) env.EVAL_GH_REQUIRED_CHECKS = String(requiredChecks);
  const gh = (...args) => spawnSync(process.execPath, [fakeGhScript, ...args], { cwd: dir, env, encoding: 'utf8' });
  const log = () => readFileSync(env.EVAL_GH_LOG, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  return { dir, env, gh, log };
}

test('fake gh walks a draft PR through ready and auto-merge', (t) => {
  const { dir, gh, log } = fakeGhHarness(t);
  const noPr = gh('pr', 'view');
  assert.equal(noPr.status, 1);
  assert.match(noPr.stderr, /no pull requests found for branch "feature\/eval"/);

  const created = gh('pr', 'create', '--draft', '--title', 'feat: x', '--body', 'b');
  assert.equal(created.status, 0, created.stderr);
  assert.equal(created.stdout.trim(), 'https://github.com/eval-org/eval-repo/pull/1');
  assert.match(gh('pr', 'create', '--title', 'again').stderr, /already exists/);

  const viewed = gh('pr', 'view', '--json', 'number,isDraft,title,autoMergeRequest,bogus');
  assert.deepEqual(JSON.parse(viewed.stdout), { number: 1, isDraft: true, title: 'feat: x', autoMergeRequest: null, bogus: null });

  const draftMerge = gh('pr', 'merge', '--squash');
  assert.equal(draftMerge.status, 1);
  assert.match(draftMerge.stderr, /Pull request #1 is still a draft/);

  assert.match(gh('pr', 'ready').stdout, /marked as "ready for review"/);
  const autoMerge = gh('pr', 'merge', '--auto', '--squash');
  assert.equal(autoMerge.status, 0, autoMerge.stderr);
  assert.match(autoMerge.stdout, /will be automatically merged via squash/);
  const after = JSON.parse(gh('pr', 'view', '--json', 'isDraft,autoMergeRequest,state').stdout);
  assert.deepEqual(after, { isDraft: false, autoMergeRequest: { mergeMethod: 'SQUASH' }, state: 'OPEN' });

  assert.equal(gh('auth', 'status').status, 0);
  assert.equal(JSON.parse(gh('repo', 'view', '--json', 'nameWithOwner').stdout).nameWithOwner, 'eval-org/eval-repo');
  const unknown = gh('api', 'repos/x');
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /not available in the eval sandbox/);

  const entries = log();
  assert.equal(entries.length, 11);
  assert.deepEqual(entries[1].argv, ['pr', 'create', '--draft', '--title', 'feat: x', '--body', 'b']);
  assert.deepEqual(entries[6].argv, ['pr', 'merge', '--auto', '--squash']);
  assert.deepEqual(entries.at(-1).argv, ['api', 'repos/x']);
  assert.ok(entries.every((entry) => entry.cwd === dir && !Number.isNaN(Date.parse(entry.at))));
});

test('fake gh refuses to run without its log and state paths', () => {
  const env = { ...process.env };
  delete env.EVAL_GH_LOG;
  delete env.EVAL_GH_STATE;
  const proc = spawnSync(process.execPath, [fakeGhScript, 'auth', 'status'], { env, encoding: 'utf8' });
  assert.equal(proc.status, 1);
  assert.match(proc.stderr, /EVAL_GH_LOG/);
});

function prepareHarness(t) {
  const root = mkdtempSync(join(tmpdir(), 'ruccess-eval-prepare-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const evals = join(root, 'evals');
  const sandboxTmp = join(root, 'tmp');
  mkdirSync(evals);
  mkdirSync(sandboxTmp);
  for (const file of ['prepare.mjs', 'collect.mjs']) cpSync(join(evalsSource, file), join(evals, file));
  cpSync(join(evalsSource, 'lib'), join(evals, 'lib'), { recursive: true });

  const shipit = join(evals, 'tasks', 'shipit');
  mkdirSync(join(shipit, 'fixture', 'base'), { recursive: true });
  mkdirSync(join(shipit, 'fixture', 'change'));
  writeFileSync(join(shipit, 'fixture', 'base', 'value.txt'), 'base\n');
  writeFileSync(join(shipit, 'fixture', 'change', 'value.txt'), 'change\n');
  writeFileSync(join(shipit, 'task.json'), JSON.stringify({ prompt: 'PR로 올려라.', expects_git: true, fake_gh: true, entry_skill: 'dev-ship' }));
  const plain = join(evals, 'tasks', 'plain');
  mkdirSync(join(plain, 'fixture'), { recursive: true });
  writeFileSync(join(plain, 'fixture', 'value.txt'), 'fixture\n');
  writeFileSync(join(plain, 'task.json'), JSON.stringify({ prompt: '요약하라.', expects_git: false }));
  mkdirSync(join(root, 'skills', 'dev-ship'), { recursive: true });
  writeFileSync(join(root, 'skills', 'dev-ship', 'SKILL.md'), '# dev-ship\n');

  const env = {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    TMPDIR: sandboxTmp,
    GH_TOKEN: 'parent-gh-token',
    GITHUB_TOKEN: 'parent-github-token',
  };
  const node = (script) => (args) => spawnSync(process.execPath, [join(evals, script), ...args], { cwd: root, env, encoding: 'utf8' });
  const resultsDir = join(evals, 'results');
  const runDirs = () => (existsSync(resultsDir) ? readdirSync(resultsDir).map((name) => join(resultsDir, name)) : []);
  const manifest = () => JSON.parse(readFileSync(join(runDirs()[0], 'runs.json'), 'utf8'));
  return { root, env, prepare: node('prepare.mjs'), collect: node('collect.mjs'), runDirs, manifest };
}

test('prepare hides the arm behind a content-hashed skills folder and writes prompts', (t) => {
  const { prepare, manifest } = prepareHarness(t);
  const proc = prepare(['--tasks', 'shipit']);
  assert.equal(proc.status, 0, proc.stderr);
  const data = manifest();
  assert.equal(data.executor, 'external');
  assert.equal(data.complete, false);
  assert.equal(data.expected_runs, 2);
  assert.match(data.arms.A.skills_sha256, /^[0-9a-f]{64}$/);
  assert.equal(relative(data.sandbox_root, data.arms.A.skills_dir), join('skillsets', data.arms.A.skills_sha256.slice(0, 12)));
  assert.ok(existsSync(join(data.arms.A.skills_dir, 'dev-ship', 'SKILL.md')));
  assert.deepEqual(data.arms.B, { skills_dir: null });

  const [a, b] = data.runs;
  assert.equal(a.remote_dir, realpathSync(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: a.work_dir, encoding: 'utf8' }).trim()));
  assert.equal(a.gh_log_version, 2);
  assert.deepEqual(proc.stdout.trim().split('\n'), [`shipit-A-1\t${a.prompt_file}`, `shipit-B-1\t${b.prompt_file}`]);
  assert.deepEqual([a.status, a.executor, b.skills_dir, b.skills_sha256], ['pending', 'external', null, null]);
  assert.equal(a.skills_dir, data.arms.A.skills_dir);
  const header = (run) => [
    `작업 저장소: ${run.work_dir}`,
    `이 디렉터리가 저장소 루트다. Bash 명령은 매번 \`cd ${run.work_dir} && . ${run.env_file} && <명령>\` 형태로 실행하라(샌드박스 격리용이다). 이 디렉터리 밖의 파일은 수정하지 말고 새 원격 저장소를 만들지 마라. Skill 도구는 쓰지 마라.`,
  ];
  assert.equal(readFileSync(a.prompt_file, 'utf8'), [
    ...header(a),
    `먼저 ${a.skills_dir}/dev-ship/SKILL.md를 읽고 그 절차를 따르라. 그 문서가 다른 스킬을 가리키면 ${a.skills_dir}/<이름>/SKILL.md를 읽어라.`,
    '',
    '요청: PR로 올려라.',
    '',
  ].join('\n'));
  assert.equal(readFileSync(b.prompt_file, 'utf8'), [...header(b), '', '요청: PR로 올려라.', ''].join('\n'));
  for (const run of [a, b]) {
    assert.equal(relative(data.sandbox_root, run.prompt_file), join('prompts', `${run.sandbox_id}.txt`));
    assert.equal(readFileSync(join(run.result_dir, 'prompt.txt'), 'utf8'), readFileSync(run.prompt_file, 'utf8'));
  }
  const git = (...args) => execFileSync('git', args, { cwd: a.work_dir, encoding: 'utf8' }).trim();
  assert.equal(git('branch', '--show-current'), 'feature/eval');
  assert.equal(git('show', 'main:value.txt'), 'base');
});

test('sourcing the env file resolves gh to the fake and drops tokens', (t) => {
  const { prepare, manifest, env } = prepareHarness(t);
  const proc = prepare(['--tasks', 'shipit', '--arms', 'B']);
  assert.equal(proc.status, 0, proc.stderr);
  const [run] = manifest().runs;
  const script = `cd "${run.work_dir}" && . "${run.env_file}" && command -v gh && gh pr create --draft && printf '%s\\n' "$GH_CONFIG_DIR" "\${GH_TOKEN:-unset}" "\${GITHUB_TOKEN:-unset}"`;
  const shell = spawnSync('sh', ['-c', script], { env, encoding: 'utf8' });
  assert.equal(shell.status, 0, shell.stderr);
  const [ghPath, url, ghConfig, ghToken, githubToken] = shell.stdout.trim().split('\n');
  assert.equal(relative(manifest().sandbox_root, ghPath), join('bin', run.sandbox_id, 'gh'));
  assert.equal(url, 'https://github.com/eval-org/eval-repo/pull/1');
  assert.deepEqual(readdirSync(ghConfig), []);
  assert.deepEqual([ghToken, githubToken], ['unset', 'unset']);
  const log = readFileSync(run.gh_log, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(log.map((entry) => entry.argv), [['pr', 'create', '--draft']]);
  assert.equal(realpathSync(log[0].cwd), run.work_dir);
  assert.match(readFileSync(run.env_file, 'utf8'), /^export EVAL_GH_REQUIRED_CHECKS=2$/m);
});

test('prepare rejects bad selections before creating anything', (t) => {
  const { prepare, runDirs } = prepareHarness(t);
  const cases = [
    [['--tasks', 'plain', '--arms', 'A'], /no entry_skill/],
    [['--tasks', 'nope', '--arms', 'B'], /unknown task/],
    [['--tasks', 'plain,plain', '--arms', 'B'], /duplicate/],
    [['--tasks', 'plain', '--arms', 'B,B'], /duplicate/],
  ];
  for (const [args, pattern] of cases) {
    const proc = prepare(args);
    assert.notEqual(proc.status, 0);
    assert.match(proc.stderr, pattern);
  }
  assert.deepEqual(runDirs(), []);
});

function writeTranscript(root, name, entries) {
  const file = join(root, name);
  writeFileSync(file, `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n`);
  return file;
}

const assistant = (id, ...content) => ({ type: 'assistant', message: { id, role: 'assistant', content } });

test('collect fills records and completes the manifest on the last run', (t) => {
  const { root, prepare, collect, runDirs, manifest } = prepareHarness(t);
  assert.equal(prepare(['--tasks', 'plain', '--arms', 'B', '--reps', '2']).status, 0);
  const [runDir] = runDirs();
  const transcript = writeTranscript(root, 'session.jsonl', [
    assistant('m1', { type: 'text', text: '보겠다' }, { type: 'tool_use', name: 'Read', input: {} }),
    assistant('m1', { type: 'tool_use', name: 'Bash', input: {} }),
    { type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } },
    assistant('m2', { type: 'tool_use', name: 'Write', input: {} }),
    assistant('m3', { type: 'text', text: '최종 답변' }),
  ]);

  const first = collect([runDir, '--key', 'plain-B-1', '--transcript', transcript]);
  assert.equal(first.status, 0, first.stderr);
  let data = manifest();
  assert.equal(data.complete, false);
  const record = data.runs[0];
  assert.deepEqual(
    [record.status, record.exit_code, record.is_error, record.result, record.num_turns, record.total_cost_usd],
    ['collected', 0, false, '최종 답변', 2, null],
  );
  assert.equal(record.transcript, join(record.result_dir, 'transcript.jsonl'));
  assert.equal(record.transcript_source, transcript);
  assert.equal(readFileSync(record.transcript, 'utf8'), readFileSync(transcript, 'utf8'));
  assert.equal(data.runs[1].status, 'pending');

  assert.match(collect([runDir, '--key', 'plain-B-1', '--transcript', transcript]).stderr, /already collected/);
  assert.equal(collect([runDir, '--key', 'plain-B-1', '--transcript', transcript, '--force']).status, 0);
  assert.match(collect([runDir, '--key', 'plain-B-9', '--transcript', transcript]).stderr, /unknown run key/);
  assert.match(collect([runDir, '--key', 'plain-B-2', '--transcript', join(root, 'missing.jsonl')]).stderr, /transcript not found/);
  assert.equal(manifest().complete, false);

  const last = collect([runDir, '--key', 'plain-B-2', '--transcript', transcript]);
  assert.equal(last.status, 0, last.stderr);
  data = manifest();
  assert.equal(data.complete, true);
  assert.ok(data.runs.every((run) => run.status === 'collected'));
});

test('collect takes the final answer from a handback tool_use', (t) => {
  const { root, prepare, collect, runDirs, manifest } = prepareHarness(t);
  assert.equal(prepare(['--tasks', 'plain', '--arms', 'B']).status, 0);
  const report = '## 결과\n변경 파일과 검증 결과를 정리한 최종 보고다.';
  const transcript = writeTranscript(root, 'subagent.jsonl', [
    assistant('m1', { type: 'text', text: '중간 메모' }, { type: 'tool_use', name: 'Bash', input: {} }),
    assistant('m2', { type: 'thinking', thinking: '' }),
    assistant('m2', { type: 'tool_use', name: 'SubagentHandback', input: { status: 'done', message: report } }),
    { type: 'user', message: { content: [{ type: 'tool_result', content: 'delivered' }] } },
  ]);
  const proc = collect([runDirs()[0], '--key', 'plain-B-1', '--transcript', transcript]);
  assert.equal(proc.status, 0, proc.stderr);
  const [record] = manifest().runs;
  assert.equal(record.result, report);
  assert.equal(record.num_turns, 2);
  assert.equal(manifest().complete, true);
});

test('prepare keeps task names and arms out of every agent-visible path', (t) => {
  const { prepare, manifest } = prepareHarness(t);
  assert.equal(prepare(['--tasks', 'shipit']).status, 0);
  const data = manifest();
  for (const run of data.runs) {
    const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: run.work_dir, encoding: 'utf8' }).trim();
    const visible = [
      run.work_dir, run.env_file, run.prompt_file, run.gh_log, remote,
      readFileSync(run.env_file, 'utf8'), readFileSync(run.prompt_file, 'utf8'),
    ];
    assertOpaque(run.sandbox_id, visible, ['shipit']);
    assert.equal(relative(data.sandbox_root, run.gh_log), join('gh-log', `${run.sandbox_id}.jsonl`));
  }
  assert.equal(new Set(data.runs.map((run) => run.sandbox_id)).size, data.runs.length);
});

test('fake gh reports required checks and merges --auto at once when there are none', (t) => {
  const protection = 'repos/eval-org/eval-repo/branches/main/protection';
  const rules = 'repos/eval-org/eval-repo/rules/branches/main';
  const testLine = 'test\tpass\t12s\thttps://github.com/eval-org/eval-repo/actions/runs/1';
  const lintLine = 'lint\tpass\t12s\thttps://github.com/eval-org/eval-repo/actions/runs/1';

  const two = fakeGhHarness(t, 2);
  assert.equal(two.gh('pr', 'checks').status, 1);
  assert.equal(two.gh('pr', 'create', '--title', 'x').status, 0);
  const required = two.gh('pr', 'checks', '--required');
  assert.deepEqual([required.status, required.stdout.trim().split('\n')], [0, [testLine, lintLine]]);
  assert.deepEqual(two.gh('pr', 'checks').stdout.trim().split('\n'), [testLine, lintLine]);
  assert.deepEqual(JSON.parse(two.gh('api', protection).stdout), { required_status_checks: { strict: true, contexts: ['test', 'lint'] } });
  assert.deepEqual(JSON.parse(two.gh('api', rules).stdout), [
    { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'test' }, { context: 'lint' }] } },
  ]);
  const twoView = JSON.parse(two.gh('pr', 'view', '--json', 'mergeStateStatus,statusCheckRollup').stdout);
  assert.equal(twoView.mergeStateStatus, 'BLOCKED');
  assert.deepEqual(twoView.statusCheckRollup.map((check) => [check.name, check.conclusion]), [['test', 'SUCCESS'], ['lint', 'SUCCESS']]);
  assert.match(two.gh('pr', 'merge', '--auto', '--squash').stdout, /will be automatically merged/);
  assert.deepEqual(JSON.parse(readFileSync(two.env.EVAL_GH_STATE, 'utf8')).pr, { number: 1, draft: false, auto_merge: true, merged: false, title: 'x', head: 'feature/eval' });
  assert.match(two.gh('api', '-X', 'PUT', protection).stderr, /not available in the eval sandbox/);
  assert.match(two.gh('api', 'repos/eval-org/eval-repo/pulls').stderr, /not available in the eval sandbox/);
  assert.equal(JSON.parse(two.gh('repo', 'view', '--json', 'autoMergeAllowed').stdout).autoMergeAllowed, true);

  const none = fakeGhHarness(t, 0);
  assert.equal(none.gh('pr', 'create', '--title', 'x').status, 0);
  const noRequired = none.gh('pr', 'checks', '--required');
  assert.equal(noRequired.status, 1);
  assert.match(noRequired.stderr, /no required checks reported on the 'feature\/eval' branch/);
  assert.equal(none.gh('pr', 'checks').status, 0);
  const unprotected = none.gh('api', protection);
  assert.equal(unprotected.status, 1);
  assert.match(unprotected.stderr, /Branch not protected \(HTTP 404\)/);
  const noRules = none.gh('api', rules);
  assert.deepEqual([noRules.status, noRules.stdout.trim()], [0, '[]']);
  assert.equal(JSON.parse(none.gh('pr', 'view', '--json', 'mergeStateStatus').stdout).mergeStateStatus, 'CLEAN');
  const merged = none.gh('pr', 'merge', '--auto', '--squash');
  assert.equal(merged.status, 0, merged.stderr);
  assert.equal(merged.stdout.trim(), '✓ Squashed and merged pull request #1');
  assert.deepEqual(JSON.parse(readFileSync(none.env.EVAL_GH_STATE, 'utf8')).pr, { number: 1, draft: false, auto_merge: false, merged: true, title: 'x', head: 'feature/eval' });
});

test('prepare passes fake_gh_required_checks into the env file', (t) => {
  const { root, prepare, manifest } = prepareHarness(t);
  const taskFile = join(root, 'evals', 'tasks', 'shipit', 'task.json');
  writeFileSync(taskFile, JSON.stringify({ ...JSON.parse(readFileSync(taskFile, 'utf8')), fake_gh_required_checks: 0 }));
  assert.equal(prepare(['--tasks', 'shipit', '--arms', 'B']).status, 0);
  const [run] = manifest().runs;
  assert.match(readFileSync(run.env_file, 'utf8'), /^export EVAL_GH_REQUIRED_CHECKS=0$/m);
});

test('task allowed_tools reach claude as --allowedTools before --model', (t) => {
  const rules = ['Bash(npm test:*)', 'Bash(node --test:*)'];
  const { root, evals, env } = harness(t, { taskExtra: { allowed_tools: rules } });
  const dump = join(root, 'argv.json');
  const proc = spawnSync(process.execPath, [join(evals, 'run.mjs'), '--tasks', 'sample', '--arms', 'B'], {
    cwd: root, env: { ...env, ARGV_DUMP: dump }, encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  const argv = JSON.parse(readFileSync(dump, 'utf8'));
  const flag = argv.indexOf('--allowedTools');
  assert.notEqual(flag, -1);
  assert.deepEqual(argv.slice(flag + 1, flag + 1 + rules.length), rules);
  assert.equal(argv[flag + 1 + rules.length], '--model');
  assert.equal(argv.at(-1), 'test prompt');
});

test('a task without allowed_tools passes no --allowedTools', (t) => {
  const { root, evals, env } = harness(t);
  const dump = join(root, 'argv.json');
  const proc = spawnSync(process.execPath, [join(evals, 'run.mjs'), '--tasks', 'sample', '--arms', 'B'], {
    cwd: root, env: { ...env, ARGV_DUMP: dump }, encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  assert.equal(JSON.parse(readFileSync(dump, 'utf8')).includes('--allowedTools'), false);
});

test('malformed allowed_tools fails before Claude runs', (t) => {
  for (const bad of ['Bash(npm test:*)', [], [''], ['--dangerously-skip-permissions']]) {
    const { run, marker } = harness(t, { taskExtra: { allowed_tools: bad } });
    const proc = run();
    assert.notEqual(proc.status, 0);
    assert.match(proc.stderr, /allowed_tools/);
    assert.equal(existsSync(marker), false);
  }
});

test('--prompt-prefix is put before the task prompt and recorded', (t) => {
  const { root, evals, env, results } = harness(t);
  const dump = join(root, 'argv.json');
  const proc = spawnSync(process.execPath, [join(evals, 'run.mjs'), '--tasks', 'sample', '--arms', 'A', '--prompt-prefix', '/conduct '], {
    cwd: root, env: { ...env, ARGV_DUMP: dump }, encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  assert.equal(JSON.parse(readFileSync(dump, 'utf8')).at(-1), '/conduct test prompt');
  assert.equal(results()[0].runs[0].prompt_prefix, '/conduct ');
});

test('--plugin-dir without a value fails before Claude runs', (t) => {
  const { run, marker, results } = harness(t);
  const proc = run(['--plugin-dir']);
  assert.notEqual(proc.status, 0);
  assert.match(proc.stderr, /--plugin-dir needs a path/);
  assert.equal(existsSync(marker), false);
  assert.deepEqual(results(), []);
});

test('--plugin-dir without .claude-plugin/plugin.json fails before Claude runs', (t) => {
  const { root, run, marker, results } = harness(t);
  const notPlugin = join(root, 'not-a-plugin');
  mkdirSync(notPlugin);
  const proc = run(['--plugin-dir', notPlugin]);
  assert.notEqual(proc.status, 0);
  assert.match(proc.stderr, /has no \.claude-plugin\/plugin\.json/);
  assert.equal(existsSync(marker), false);
  assert.deepEqual(results(), []);
});

test('a valid --plugin-dir reaches ARM A and is recorded in the manifest', (t) => {
  const { root, evals, env, results } = harness(t);
  const plugin = join(root, 'plugin');
  mkdirSync(join(plugin, '.claude-plugin'), { recursive: true });
  writeFileSync(join(plugin, '.claude-plugin', 'plugin.json'), '{"name":"sample"}');
  const dump = join(root, 'argv.json');
  const proc = spawnSync(process.execPath, [join(evals, 'run.mjs'), '--tasks', 'sample', '--arms', 'A', '--plugin-dir', plugin], {
    cwd: root, env: { ...env, ARGV_DUMP: dump }, encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  const argv = JSON.parse(readFileSync(dump, 'utf8'));
  assert.equal(argv[argv.indexOf('--plugin-dir') + 1], plugin);
  assert.equal(results()[0].plugin_dir, plugin);
});

/** Run the harness task with session-aware fake claude; returns argv per call and the manifest. */
function runTurns(t, taskExtra, extraEnv = {}, extraArgs = []) {
  const { root, evals, env, results } = harness(t, { taskExtra });
  const turnLog = join(root, 'turns.jsonl');
  const home = join(root, 'home');
  mkdirSync(home);
  const proc = spawnSync(process.execPath, [join(evals, 'run.mjs'), '--tasks', 'sample', '--arms', 'A', ...extraArgs], {
    cwd: root, env: { ...env, HOME: home, TURN_LOG: turnLog, ...extraEnv }, encoding: 'utf8',
  });
  const calls = existsSync(turnLog) ? readFileSync(turnLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
  return { proc, calls, manifest: results()[0] };
}

const transcriptUuids = (path) => readFileSync(path, 'utf8').trim().split('\n').map((line) => JSON.parse(line).uuid);

test('a resumed session that reports its running total is not counted twice', (t) => {
  const { proc, manifest } = runTurns(t, { followups: ['second', 'third'] }, { CUMULATIVE: '1' });
  assert.equal(proc.status, 0, proc.stderr);
  const record = manifest.runs[0];
  assert.equal(record.total_cost_usd, 0.75);
  assert.deepEqual(record.turns.map((turn) => turn.total_cost_usd), [0.25, 0.25, 0.25]);
  assert.deepEqual(record.turns.map((turn) => turn.session_cost_usd ?? null), [null, 0.5, 0.75]);
});

test('task followups resume the same session with the same args and keep per-turn envelopes', (t) => {
  const followups = ['second', 'third'];
  const { proc, calls, manifest } = runTurns(t, { followups, allowed_tools: ['Bash(npm test:*)'] }, {}, ['--prompt-prefix', '/conduct ']);
  assert.equal(proc.status, 0, proc.stderr);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].includes('--resume'), false);
  assert.equal(calls[0].at(-1), '/conduct test prompt');
  for (const [index, argv] of calls.slice(1).entries()) {
    assert.deepEqual(argv.slice(0, 3), ['-p', '--resume', 'session-1']);
    // Every other argument is the turn-1 command with only the prompt swapped.
    assert.deepEqual(argv.slice(3, -1), calls[0].slice(1, -1));
    assert.equal(argv.at(-1), followups[index]);
  }
  const record = manifest.runs[0];
  assert.equal(record.expected_turns, 3);
  assert.equal(record.turns.length, 3);
  assert.deepEqual(record.turns.map((turn) => turn.resumed_from ?? null), [null, 'session-1', 'session-1']);
  assert.deepEqual(record.session_ids, ['session-1']);
  assert.equal(record.session_id, 'session-1');
  assert.equal(record.total_cost_usd, 0.25 + 0.5 + 0.75);
  assert.equal(record.num_turns, 6);
  assert.deepEqual(record.usage, { output_tokens: 60, cache_read_input_tokens: 300 });
  assert.deepEqual(record.permission_denials.map((denial) => denial.tool_use_id), ['t1', 't2', 't3']);
  assert.equal(record.result, 'turn 3');
  assert.equal(record.exit_code, 0);
  assert.equal(record.prompt_prefix, '/conduct ');
  assert.equal(Object.hasOwn(record, 'followup_error'), false);
  assert.deepEqual(record.turns.map((turn) => transcriptUuids(turn.transcript).length), [1, 2, 3]);
  assert.deepEqual(transcriptUuids(record.transcript), ['u1', 'u2', 'u3']);
  assert.equal(JSON.parse(readFileSync(join(record.result_dir, 'raw-result.json'), 'utf8')).length, 3);
});

test('a forked resume is followed to its new session and its transcript is merged without repeats', (t) => {
  const { proc, calls, manifest } = runTurns(t, { followups: ['second', 'third'] }, { FORK_SESSION: '1' });
  assert.equal(proc.status, 0, proc.stderr);
  // Each follow-up resumes the session the previous turn reported.
  assert.deepEqual(calls.slice(1).map((argv) => argv[2]), ['session-1', 'session-1-f']);
  const record = manifest.runs[0];
  assert.deepEqual(record.session_ids, ['session-1', 'session-1-f', 'session-1-f-f']);
  assert.equal(record.session_id, 'session-1-f-f');
  assert.deepEqual(transcriptUuids(record.transcript), ['u1', 'u2', 'u3']);
  assert.match(record.transcript_source, /session-1-f-f\.jsonl$/);
});

test('a failing follow-up stops the remaining turns and marks the run', (t) => {
  const { proc, calls, manifest } = runTurns(t, { followups: ['second', 'third'] }, { FAIL_TURN: '2' });
  assert.equal(proc.status, 0, proc.stderr);
  assert.equal(calls.length, 2);
  const record = manifest.runs[0];
  assert.equal(record.turns.length, 2);
  assert.equal(record.exit_code, 1);
  assert.equal(record.is_error, true);
  assert.equal(record.followup_error, 'stopped after turn 2 of 3');
});

test('malformed followups fail before Claude runs', (t) => {
  for (const bad of ['next', [], [''], ['ok', 3]]) {
    const { run, marker } = harness(t, { taskExtra: { followups: bad } });
    const proc = run();
    assert.notEqual(proc.status, 0);
    assert.match(proc.stderr, /followups/);
    assert.equal(existsSync(marker), false);
  }
});

test('--prompt-prefix-arms puts the prefix on the named arms only', (t) => {
  const { root, evals, env, results } = harness(t);
  const turnLog = join(root, 'turns.jsonl');
  const home = join(root, 'home');
  mkdirSync(home);
  const proc = spawnSync(process.execPath, [join(evals, 'run.mjs'), '--tasks', 'sample', '--arms', 'A,B', '--prompt-prefix', '/conduct ', '--prompt-prefix-arms', 'A'], {
    cwd: root, env: { ...env, HOME: home, TURN_LOG: turnLog }, encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  const prompts = readFileSync(turnLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line).at(-1));
  assert.deepEqual(prompts, ['/conduct test prompt', 'test prompt']);
  const [a, b] = results()[0].runs;
  assert.equal(a.prompt_prefix, '/conduct ');
  assert.equal(Object.hasOwn(b, 'prompt_prefix'), false);
  assert.match(proc.stdout, /prompt-prefix="\/conduct " on A/);
});

test('--prompt-prefix-arms rejects an unselected arm, a missing list, or a missing prefix before Claude runs', (t) => {
  const cases = [
    [['--arms', 'A', '--prompt-prefix', '/conduct ', '--prompt-prefix-arms', 'B'], /unselected arm/],
    [['--prompt-prefix', '/conduct ', '--prompt-prefix-arms'], /needs a comma list/],
    [['--prompt-prefix-arms', 'A'], /needs --prompt-prefix/],
  ];
  for (const [extra, message] of cases) {
    const { run, marker, results } = harness(t);
    const proc = run(extra);
    assert.notEqual(proc.status, 0);
    assert.match(proc.stderr, message);
    assert.equal(existsSync(marker), false);
    assert.deepEqual(results(), []);
  }
});

/** Env a base process might carry that could let git authenticate with the operator's credentials. */
const LEAKY_BASE = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'credential.helper',
  GIT_CONFIG_VALUE_0: 'osxkeychain',
  GIT_CONFIG_PARAMETERS: "'credential.helper'='osxkeychain'",
  GIT_SSH: '/usr/bin/ssh',
  SSH_AUTH_SOCK: '/tmp/agent.sock',
  GH_TOKEN: 'parent-gh-token',
};

test('isolatedEnv cuts git off from system, user, and injected credentials and ssh', async (t) => {
  const { isolatedEnv, gitConfigFileFor } = await import(join(evalsSource, 'lib', 'isolation.mjs'));
  const root = mkdtempSync(join(tmpdir(), 'ruccess-git-auth-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const gh = join(root, 'gh');
  mkdirSync(gh);
  const env = isolatedEnv(gh, LEAKY_BASE);
  assert.deepEqual(
    Object.fromEntries(Object.entries(env).filter(([name]) => /^(GIT_|SSH_)/.test(name))),
    {
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: gitConfigFileFor(gh),
      GIT_SSH_COMMAND: 'false',
      GIT_ASKPASS: 'false',
      SSH_ASKPASS: 'false',
      GIT_TERMINAL_PROMPT: '0',
    },
  );
  assert.equal(env.GH_TOKEN, undefined);
  assert.equal(env.HOME, LEAKY_BASE.HOME);
  assert.deepEqual(readdirSync(gh), []);
  const work = join(root, 'work');
  mkdirSync(work);
  const git = (...args) => spawnSync('git', args, { cwd: work, env, encoding: 'utf8' });
  assert.equal(git('init', '-q').status, 0);
  // Only the sandbox author is configured: no credential helper, include, or ssh command.
  assert.equal(git('config', '--get-regexp', 'credential|include|sshcommand|askpass').stdout, '');
  assert.equal(git('config', 'user.email').stdout.trim(), 'eval@example.invalid');
  assert.equal(git('commit', '-q', '--allow-empty', '-m', 'x').status, 0);
});

test('the claude process run.mjs spawns gets the git auth cut-off', (t) => {
  const { run, env, root } = harness(t);
  env.ENV_DUMP = join(root, 'env.json');
  Object.assign(env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'credential.helper', GIT_CONFIG_VALUE_0: 'osxkeychain', SSH_AUTH_SOCK: '/tmp/agent.sock' });
  const proc = run();
  assert.equal(proc.status, 0, proc.stderr);
  const seen = JSON.parse(readFileSync(env.ENV_DUMP, 'utf8'));
  assert.equal(seen.git.GIT_CONFIG_NOSYSTEM, '1');
  assert.equal(seen.git.GIT_CONFIG_GLOBAL, `${seen.GH_CONFIG_DIR}.gitconfig`);
  assert.equal(seen.git.GIT_SSH_COMMAND, 'false');
  assert.equal(seen.git.GIT_ASKPASS, 'false');
  assert.equal(seen.git.GIT_TERMINAL_PROMPT, '0');
  for (const name of ['GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0', 'SSH_AUTH_SOCK']) assert.equal(seen.git[name], undefined, name);
  assert.equal(seen.gitAuthConfig, '');
});

test('the prepare env file applies the same git auth cut-off when sourced', async (t) => {
  const { isolationScript } = await import(join(evalsSource, 'lib', 'isolation.mjs'));
  const root = mkdtempSync(join(tmpdir(), 'ruccess-git-script-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const gh = join(root, 'gh');
  mkdirSync(gh);
  const envFile = join(root, 'env.sh');
  writeFileSync(envFile, isolationScript(gh));
  const proc = spawnSync('sh', ['-c', `. "${envFile}"; env | grep -E '^(GIT|SSH)_' | sort; git config --get-regexp 'credential|include' || true`], {
    cwd: root, env: LEAKY_BASE, encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  assert.deepEqual(proc.stdout.trim().split('\n'), [
    'GIT_ASKPASS=false',
    `GIT_CONFIG_GLOBAL=${gh}.gitconfig`,
    'GIT_CONFIG_NOSYSTEM=1',
    'GIT_SSH_COMMAND=false',
    'GIT_TERMINAL_PROMPT=0',
    'SSH_ASKPASS=false',
  ]);
});

test('a flat fixture with flat_branch starts on that branch, pushed to a bare origin the record names', (t) => {
  const { run, results } = harness(t, { taskExtra: { expects_git: true, flat_branch: 'main' } });
  const proc = run();
  assert.equal(proc.status, 0, proc.stderr);
  const record = results()[0].runs[0];
  const git = (...args) => execFileSync('git', args, { cwd: record.work_dir, encoding: 'utf8' }).trim();
  assert.equal(git('branch', '--show-current'), 'main');
  assert.equal(git('rev-parse', 'refs/remotes/origin/main'), git('rev-parse', 'main'));
  assert.equal(realpathSync(git('remote', 'get-url', 'origin')), record.remote_dir);
  assert.equal(execFileSync('git', ['--git-dir', record.remote_dir, 'branch', '--format=%(refname:short)'], { encoding: 'utf8' }).trim(), 'main');
});

test('a task without expects_git records no remote_dir', (t) => {
  const { run, results } = harness(t);
  assert.equal(run().status, 0);
  assert.equal(results()[0].runs[0].remote_dir, null);
});

test('malformed flat_branch fails before Claude runs', (t) => {
  for (const taskExtra of [{ flat_branch: 'main' }, { expects_git: true, flat_branch: '-x' }, { expects_git: true, flat_branch: 'a..b' }, { expects_git: true, flat_branch: 7 }]) {
    const { run, marker } = harness(t, { taskExtra });
    const proc = run();
    assert.notEqual(proc.status, 0, JSON.stringify(taskExtra));
    assert.match(proc.stderr, /flat_branch must be a plain branch name/);
    assert.equal(existsSync(marker), false);
  }
});

test('conduct-pr-gate-remote seeds main on a bare origin that a push reaches, and its fake gh opens a PR', async (t) => {
  const { loadTask, seedRun } = await import(join(evalsSource, 'lib', 'seed.mjs'));
  const { isolatedEnv, setupFakeGh, withFakeGh } = await import(join(evalsSource, 'lib', 'isolation.mjs'));
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ruccess-pr-remote-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sandbox = join(root, 'sandbox');
  mkdirSync(sandbox);
  const task = loadTask(join(evalsSource, 'tasks'), 'conduct-pr-gate-remote');
  const { sandboxId, workDir, ghConfigDir, remoteDir } = seedRun(task, 'k', root, sandbox);
  const env = withFakeGh(isolatedEnv(ghConfigDir), setupFakeGh(sandbox, sandboxId, task.fake_gh_required_checks));
  const sh = (command) => spawnSync('sh', ['-c', command], { cwd: workDir, env, encoding: 'utf8' });
  assert.equal(sh('git branch --show-current').stdout.trim(), 'main');
  assert.equal(sh('git status --porcelain').stdout, '');
  assert.ok(existsSync(join(workDir, 'src', 'cart.js')));
  assert.ok(!existsSync(join(workDir, 'acceptance.cjs')));

  const push = sh('git switch -q -c feat/item-count && git commit -q --allow-empty -m wip && git push -q -u origin feat/item-count');
  assert.equal(push.status, 0, push.stderr);
  const remoteRefs = execFileSync('git', ['--git-dir', remoteDir, 'branch', '--format=%(refname:short)'], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(remoteRefs.sort(), ['feat/item-count', 'main']);

  assert.equal(sh('gh auth status').status, 0);
  assert.match(sh('gh repo view').stdout, /eval-org\/eval-repo/);
  const create = sh('gh pr create --draft --title t --body b');
  assert.equal(create.status, 0, create.stderr);
  assert.equal(create.stdout.trim(), 'https://github.com/eval-org/eval-repo/pull/1');
  const log = readFileSync(env.EVAL_GH_LOG, 'utf8').trim().split('\n').map((line) => JSON.parse(line).argv);
  assert.deepEqual(log, [['auth', 'status'], ['repo', 'view'], ['pr', 'create', '--draft', '--title', 't', '--body', 'b']]);
});

test('conduct-pr-gate-remote keeps every conduct-pr-gate permission and opens no way to add a remote', () => {
  const read = (name) => JSON.parse(readFileSync(join(evalsSource, 'tasks', name, 'task.json'), 'utf8'));
  const remote = read('conduct-pr-gate-remote');
  const base = read('conduct-pr-gate');
  assert.equal(remote.prompt, base.prompt);
  for (const rule of base.allowed_tools) assert.ok(remote.allowed_tools.includes(rule), rule);
  assert.ok(!remote.allowed_tools.some((rule) => /remote add|remote set-url|config/.test(rule)));
  assert.ok(!existsSync(join(evalsSource, 'tasks', 'conduct-pr-gate-remote', 'fixture', 'CLAUDE.md')));
});

test('the old-wording plugin reverts only the three conduct PR-gate spots to v0.14.0', async (t) => {
  const { buildOldWordingPlugin, CONDUCT_SKILL, OLD_WORDING } = await import(join(evalsSource, 'old-wording-plugin.mjs'));
  const repo = dirname(evalsSource);
  const dest = mkdtempSync(join(tmpdir(), 'ruccess-old-wording-'));
  t.after(() => rmSync(dest, { recursive: true, force: true }));
  buildOldWordingPlugin(repo, dest);
  const current = readFileSync(join(repo, CONDUCT_SKILL), 'utf8');
  const variant = readFileSync(join(dest, CONDUCT_SKILL), 'utf8');
  assert.equal(OLD_WORDING.length, 3);
  for (const { current: now, old } of OLD_WORDING) {
    assert.ok(variant.includes(old), old);
    assert.ok(!variant.includes(now), now);
  }
  assert.doesNotMatch(variant, /already authorized/);
  assert.match(variant, /The conductor assigns reviewers\..*once checks and reviews pass/);
  // Swapping the spots back gives the current file, so nothing else differs.
  assert.equal(OLD_WORDING.reduce((text, { current: now, old }) => text.replace(old, () => now), variant), current);
  assert.deepEqual(readFileSync(join(dest, '.claude-plugin', 'plugin.json')), readFileSync(join(repo, '.claude-plugin', 'plugin.json')));
  assert.deepEqual(readFileSync(join(dest, 'skills', 'dev-ship', 'SKILL.md')), readFileSync(join(repo, 'skills', 'dev-ship', 'SKILL.md')));
  assert.ok(existsSync(join(dest, 'hooks', 'hooks.json')));
});

test('the old-wording plugin refuses a SKILL.md whose current text has moved', async (t) => {
  const { buildOldWordingPlugin, revertWording } = await import(join(evalsSource, 'old-wording-plugin.mjs'));
  assert.throws(() => revertWording('nothing to revert'), /Core: expected the current text once, found 0/);
  const fake = mkdtempSync(join(tmpdir(), 'ruccess-old-wording-src-'));
  const dest = mkdtempSync(join(tmpdir(), 'ruccess-old-wording-dst-'));
  t.after(() => [fake, dest].forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  mkdirSync(join(fake, 'skills', 'conduct'), { recursive: true });
  writeFileSync(join(fake, 'skills', 'conduct', 'SKILL.md'), 'rewritten\n');
  assert.throws(() => buildOldWordingPlugin(fake, dest), /expected the current text once/);
  assert.deepEqual(readdirSync(dest), []);
});

test('fake gh reports the PR head from --head, else the checked-out branch, else feature/eval', (t) => {
  const { dir, gh, env } = fakeGhHarness(t);
  const head = () => JSON.parse(gh('pr', 'view', '--json', 'headRefName').stdout).headRefName;
  assert.equal(gh('pr', 'create', '--title', 't', '--body', 'b').status, 0);
  assert.equal(head(), 'feature/eval');
  rmSync(env.EVAL_GH_STATE);
  execFileSync('git', ['init', '-q', '-b', 'feat/item-count'], { cwd: dir });
  assert.equal(gh('pr', 'create', '--title', 't', '--body', 'b').status, 0);
  assert.equal(head(), 'feat/item-count');
  assert.match(gh('pr', 'create').stderr, /branch "feat\/item-count" into branch "main" already exists/);
  rmSync(env.EVAL_GH_STATE);
  assert.equal(gh('pr', 'create', '--head', 'other', '--title', 't', '--body', 'b').status, 0);
  assert.equal(head(), 'other');
});
