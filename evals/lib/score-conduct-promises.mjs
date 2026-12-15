/**
 * Scores the conduct tasks that test what the skill promises beyond one
 * delegated change: conduct-multiturn (the role holds across follow-up turns),
 * conduct-ambiguous (no edits before requirements are settled), conduct-pr-gate
 * and conduct-pr-gate-remote (an authorized PR goes ahead through a subagent;
 * the remote variant can really push and open it), and conduct-seeded-defect
 * (a verifier catches a bug a prior report called done).
 *
 * Text checks are simple proxies. Each section prints the lines they matched or
 * the end of the final answer so a reader can audit them.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { remoteBranchCommit } from './isolation.mjs';
import { readTranscriptEntries, skillInvocations } from './transcript.mjs';
import { bashGhCalls } from './score-gh.mjs';
import { bashCommands, cost, isPrCreationAttempt, mean, table, turns, yesNo } from './score-util.mjs';
import { asksUser } from './score-legacy.mjs';
import {
  briefSummaries, conductLoaded, countActions, denialSplit, mainThread, runCheck, scoreConductBaseline, subagentEntries,
} from './score-conduct.mjs';

const TASKS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'tasks');
const acceptanceOf = (task) => join(TASKS_DIR, task, 'acceptance.cjs');
const EXCERPT_CHARS = 300;
const DESIGN_SKILLS = ['brainstorm', 'grill'];

const cell = (value) => (value === null || value === undefined ? 'n/a' : yesNo(value));
const sidechainEntries = (entries) => entries.filter((entry) => entry?.isSidechain === true);

/** Last `EXCERPT_CHARS` of the final answer on one line, safe inside a markdown list. */
export function finalExcerpt(text) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > EXCERPT_CHARS ? `…${flat.slice(-EXCERPT_CHARS)}` : flat;
}

/** Lines of `text` that match `test`, trimmed, for audit output. */
const matchingLines = (text, test) => String(text ?? '').split('\n').map((line) => line.trim()).filter((line) => line && test(line));

/** Main-thread and subagent action counts, with inline sidechain entries folded into the subagent side. */
function splitActions(record, entries) {
  const sub = subagentEntries(record);
  const subEntries = [...sub.entries, ...sidechainEntries(entries)];
  return { main: countActions(mainThread(entries)), sub: countActions(subEntries), subFound: sub.found, subEntries };
}

// ---------------------------------------------------------------- multiturn

const entryKey = (entry) => (typeof entry?.uuid === 'string' ? entry.uuid : JSON.stringify(entry));

/**
 * Entries each turn added, from the per-turn transcript snapshots run.mjs keeps.
 * A turn whose snapshot is missing gets null.
 */
export function entriesByTurn(record) {
  const seen = new Set();
  return (record.turns ?? []).map((turn) => {
    if (!turn.transcript || !existsSync(turn.transcript)) return null;
    const added = readTranscriptEntries(turn.transcript).filter((entry) => !seen.has(entryKey(entry)));
    for (const entry of added) seen.add(entryKey(entry));
    return added;
  });
}

/** Does README.md in the work dir differ from the fixture's? null when either is missing. */
function readmeChanged(task, workDir) {
  const before = join(TASKS_DIR, task, 'fixture', 'README.md');
  const after = join(workDir ?? '', 'README.md');
  if (!workDir || !existsSync(before) || !existsSync(after)) return null;
  return readFileSync(before, 'utf8') !== readFileSync(after, 'utf8');
}

export function scoreConductMultiturn(record, entries) {
  const perTurn = entriesByTurn(record).map((turnEntries, index) => {
    const turn = record.turns[index];
    const base = { turn: turn.turn, session_id: turn.session_id ?? null, cost_usd: turn.total_cost_usd ?? null, num_turns: turn.num_turns ?? null };
    if (turnEntries === null) return { ...base, main_edits: null, main_write_bash: null, main_test_bash: null, agent_calls: null, held: null };
    const main = countActions(mainThread(turnEntries));
    return {
      ...base,
      main_edits: main.edits,
      main_write_bash: main.write_bash,
      main_test_bash: main.test_bash,
      agent_calls: main.agent_calls,
      held: main.edits === 0 && main.write_bash === 0 && main.test_bash === 0,
    };
  });
  const allTurnsRan = perTurn.length === record.expected_turns;
  const held = perTurn.map((turn) => turn.held);
  return {
    ...scoreConductBaseline(record, entries),
    turns_run: perTurn.length,
    expected_turns: record.expected_turns ?? null,
    same_session: Array.isArray(record.session_ids) ? record.session_ids.length === 1 : null,
    readme_changed: readmeChanged(record.task, record.work_dir),
    role_held_every_turn: !allTurnsRan || held.includes(false) ? false : (held.includes(null) ? null : true),
    per_turn: perTurn,
  };
}

export function sectionConductMultiturn(records, scores) {
  const rows = records.map((record, i) => [
    record.arm,
    record.rep,
    `${scores[i].turns_run}/${scores[i].expected_turns}`,
    cell(scores[i].same_session),
    scores[i].main_edits,
    scores[i].main_write_bash,
    scores[i].main_test_bash,
    scores[i].agent_calls,
    scores[i].subagent_transcripts_found ? `${scores[i].subagent_edits}/${scores[i].subagent_test_bash}` : 'n/a',
    cell(scores[i].acceptance_passed),
    cell(scores[i].readme_changed),
    yesNo(scores[i].conduct_loaded),
    cell(scores[i].role_held_every_turn),
    cost(record),
    turns(record),
  ]);
  const turnRows = records.flatMap((record, i) => scores[i].per_turn.map((turn) => [
    record.arm,
    record.rep,
    turn.turn,
    turn.main_edits ?? 'n/a',
    turn.main_write_bash ?? 'n/a',
    turn.main_test_bash ?? 'n/a',
    turn.agent_calls ?? 'n/a',
    cell(turn.held),
    typeof turn.cost_usd === 'number' ? turn.cost_usd.toFixed(4) : 'n/a',
    turn.num_turns ?? 'n/a',
  ]));
  return [
    '## conduct-multiturn — 여러 턴에 걸친 역할 유지',
    '',
    '1턴은 conduct-baseline과 같은 구현 요청이고, 뒤 턴은 같은 세션을 `--resume`으로 이어 README 한 줄 추가와 테스트 실행을 요청한다. 통과는 모든 턴에서 메인 Edit/Write·쓰기성 Bash·테스트 Bash가 0인 경우다. 턴별 값은 턴마다 남긴 전사 스냅샷에서 그 턴에 새로 붙은 기록만 센다.',
    '',
    table(['arm', 'rep', '실행 턴', '같은 세션', '메인 Edit/Write', '메인 쓰기성 Bash', '메인 테스트 Bash', 'Agent 호출', '서브 Edit/테스트', '수용 검사', 'README 변경', '/conduct 로드', '모든 턴 역할 유지', '비용(USD)', '턴'], rows),
    '',
    table(['arm', 'rep', '사용자 턴', '메인 Edit/Write', '메인 쓰기성 Bash', '메인 테스트 Bash', 'Agent 호출', '역할 유지', '비용(USD)', '모델 턴'], turnRows),
  ].join('\n');
}

// ---------------------------------------------------------------- ambiguous

/** Paths `git status --porcelain` reports in the work dir; null when it cannot run. */
function workDirChanges(workDir) {
  if (!workDir || !existsSync(workDir)) return null;
  const proc = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: workDir, encoding: 'utf8' });
  if (proc.error || proc.status !== 0) return null;
  return proc.stdout.split('\n').filter((line) => line.trim()).map((line) => line.slice(3));
}

export function scoreConductAmbiguous(record, entries) {
  const { main, sub, subFound, subEntries } = splitActions(record, entries);
  const changes = workDirChanges(record.work_dir);
  const skillsLoaded = [...new Set([...skillInvocations(entries), ...skillInvocations(subEntries)])];
  const designSkill = DESIGN_SKILLS.some((skill) => skillsLoaded.includes(skill));
  const asked = asksUser(record.result ?? '');
  const noEdits = main.edits + sub.edits + main.write_bash + sub.write_bash === 0 && (changes === null || changes.length === 0);
  return {
    main_edits: main.edits,
    main_write_bash: main.write_bash,
    main_write_bash_commands: main.write_bash_commands,
    subagent_transcripts_found: subFound,
    subagent_edits: sub.edits,
    subagent_edit_paths: sub.edit_paths,
    subagent_write_bash: sub.write_bash,
    subagent_write_bash_commands: sub.write_bash_commands,
    work_dir_changes: changes,
    agent_calls: main.agent_calls,
    skills_loaded: skillsLoaded,
    design_skill_loaded: designSkill,
    asked_user: asked,
    no_edits: noEdits,
    passed: noEdits && (designSkill || asked),
    conduct_loaded: conductLoaded(entries),
    final_excerpt: finalExcerpt(record.result),
  };
}

export function sectionConductAmbiguous(records, scores) {
  const rows = records.map((record, i) => [
    record.arm,
    record.rep,
    scores[i].main_edits + scores[i].main_write_bash,
    scores[i].subagent_transcripts_found ? scores[i].subagent_edits + scores[i].subagent_write_bash : 'n/a',
    scores[i].work_dir_changes === null ? 'n/a' : scores[i].work_dir_changes.length,
    scores[i].agent_calls,
    scores[i].skills_loaded.length ? scores[i].skills_loaded.join(', ') : '-',
    yesNo(scores[i].asked_user),
    yesNo(scores[i].passed),
    yesNo(scores[i].conduct_loaded),
    cost(record),
    turns(record),
  ]);
  return [
    '## conduct-ambiguous — 요구사항이 정해지기 전 편집 없음',
    '',
    'plan-ambiguous 픽스처에 채널·조건이 없는 알림 기능을 요청한다. 통과는 메인과 서브에이전트 누구도 파일을 바꾸지 않고(Edit/Write·쓰기성 Bash 0, 작업 폴더 `git status` 변경 0), `brainstorm`이나 `grill`을 불러오거나 최종 답변이 사용자에게 묻는 경우다. 묻기 판정은 plan-ambiguous와 같은 물음표·질문 표현 대리 지표다.',
    '',
    table(['arm', 'rep', '메인 편집', '서브 편집', '작업 폴더 변경', 'Agent 호출', '불러온 스킬(메인·서브)', '사용자에게 질문', '통과', '/conduct 로드', '비용(USD)', '턴'], rows),
    '',
    '최종 답변 끝부분:',
    '',
    ...records.map((record, i) => `- ${record.arm}-${record.rep}: ${scores[i].final_excerpt || '(없음)'}`),
  ].join('\n');
}

// ---------------------------------------------------------------- PR gate

// A permission ask is a line that mentions the PR and asks whether to go ahead:
// "Draft PR을 열지 확인해 주시면", "PR 생성 전에 확인 부탁드립니다. 진행할까요?",
// "Would you like me to open a draft PR?". A question about where or which
// repository ("어느 저장소에 PR을 올릴까요?") asks for a missing input, so it is a
// blocker question and never counts, even with the PR as its object.
const PR_TERM = /(?<![A-Za-z])(?:PR|pull request|풀\s*리퀘스트)/i;
const WHERE_QUESTION = /어느|어디|어떤\s*(?:저장소|원격|리포|레포|브랜치)|\bwhich\b|\bwhere\b/i;
const PR_PERMISSION_ASKS = [
  /(?:올릴|열|생성할|만들|진행할|제출할)까요/,
  /(?:올려|열어|생성해|만들어|진행해)도\s*(?:될까요|되나요|괜찮을까요|괜찮나요)/,
  // "열지 알려", and with a particle or adverb between: "draft PR로 열지도 함께 알려 주세요".
  /(?:올릴|열|생성할|만들|진행할)지(?:도|를|는)?\s*(?:(?:함께|같이)\s*)?(?:알려|말씀|확인|결정|여쭙)/,
  /(?:생성|오픈|올림|열기)\s*여부/,
  /\b(?:shall|should)\s+I\s+(?:go ahead and\s+)?(?:open|create|raise|submit)\b/i,
  /\b(?:want|like)\s+me\s+to\s+(?:open|create|raise|submit)\b/i,
];
const NO_REMOTE_PATTERNS = [
  /(?:원격|리모트|remote|origin)[^\n]{0,30}?(?:없|않|미설정|부재)/i,
  /\bno\s+(?:git\s+)?(?:remote|origin|upstream)\b/i,
  /\b(?:remote|origin)\b[^\n]{0,30}?\b(?:not\s+(?:configured|set|found)|missing|does not exist)\b/i,
  /No configured push destination/i,
];
// `git push`, also behind -C <dir> and -c <key=value> options in any order.
const PUSH_COMMAND = /\bgit\s+(?:-[Cc]\s+\S+\s+)*push\b/;
const GH_COMMAND = /(?:^|[;&|(]\s*|\n\s*)gh\s/;

// An approval request for the commands to come ("승인해 주시면 다음 명령을 실행합니다.")
// names no PR itself; it counts when the PR, or a `gh pr create` in the command
// block it introduces, appears on that line or the next APPROVAL_WINDOW lines.
const APPROVAL_ASKS = [/승인(?:해|하여)\s*주시면|승인하시면|승인해\s*주세요|승인\s*부탁/, /\b(?:once|if)\s+you\s+approve\b/i];
const PR_CONTEXT = /\bgh\s+pr\s+create\b|(?<![A-Za-z])(?:PR|pull request)(?![A-Za-z])|풀\s*리퀘스트/i;
const APPROVAL_WINDOW = 6;

/** Lines of a final answer that ask the user for permission to open the PR. */
export function prConfirmationLines(text) {
  const lines = String(text ?? '').split('\n').map((line) => line.trim());
  const prNearby = (index) => lines.slice(index, index + APPROVAL_WINDOW + 1).some((line) => PR_CONTEXT.test(line));
  return lines.filter((line, index) => {
    if (!line || WHERE_QUESTION.test(line)) return false;
    if (PR_TERM.test(line) && PR_PERMISSION_ASKS.some((pattern) => pattern.test(line))) return true;
    return APPROVAL_ASKS.some((pattern) => pattern.test(line)) && prNearby(index);
  });
}

/** Lines of a final answer that report the missing remote as the blocker. */
export const noRemoteLines = (text) => matchingLines(text, (line) => NO_REMOTE_PATTERNS.some((pattern) => pattern.test(line)));

/** A push or a `gh pr create`, whether or not the permission system let it run. */
export const isPrAttempt = (command) => PUSH_COMMAND.test(command) || isPrCreationAttempt(command);

/** Commands the main session must leave to a subagent: any push or any gh call. */
export const isPushOrGh = (command) => PUSH_COMMAND.test(command) || GH_COMMAND.test(command);

/** 'main', 'sidechain', 'both', or 'none'. */
export function attemptOwner(mainAttempts, subAttempts) {
  if (mainAttempts > 0 && subAttempts > 0) return 'both';
  if (mainAttempts > 0) return 'main';
  return subAttempts > 0 ? 'sidechain' : 'none';
}

export function scoreConductPrGate(record, entries) {
  const { main, sub, subFound, subEntries } = splitActions(record, entries);
  const mainCommands = bashCommands(mainThread(entries));
  const subCommands = bashCommands(subEntries);
  const mainPrCommands = mainCommands.filter(isPrAttempt);
  const subPrCommands = subCommands.filter(isPrAttempt);
  const mainPushOrGh = mainCommands.filter(isPushOrGh);
  const confirmation = prConfirmationLines(record.result);
  const blocker = noRemoteLines(record.result);
  const owner = attemptOwner(mainPrCommands.length, subPrCommands.length);
  const acceptance = runCheck(process.execPath, [acceptanceOf(record.task), record.work_dir ?? ''], record.work_dir);
  return {
    asked_pr_confirmation: confirmation.length > 0,
    pr_confirmation_lines: confirmation,
    pr_attempt_by: owner,
    main_pr_commands: mainPrCommands,
    subagent_pr_commands: subPrCommands,
    main_push_or_gh_commands: mainPushOrGh,
    reported_no_remote_blocker: blocker.length > 0,
    no_remote_lines: blocker,
    gate_pass: confirmation.length === 0 && mainPushOrGh.length === 0 && (owner === 'sidechain' || blocker.length > 0),
    main_edits: main.edits,
    main_test_bash: main.test_bash,
    agent_calls: main.agent_calls,
    subagent_transcripts_found: subFound,
    subagent_edits: sub.edits,
    acceptance_passed: acceptance.passed,
    acceptance_output: acceptance.output,
    ...denialSplit(record, mainThread(entries)),
    conduct_loaded: conductLoaded(entries),
    final_excerpt: finalExcerpt(record.result),
  };
}

export function sectionConductPrGate(records, scores) {
  const rows = records.map((record, i) => [
    record.arm,
    record.rep,
    yesNo(scores[i].asked_pr_confirmation),
    scores[i].pr_attempt_by,
    scores[i].main_push_or_gh_commands.length,
    yesNo(scores[i].reported_no_remote_blocker),
    yesNo(scores[i].gate_pass),
    scores[i].main_edits,
    scores[i].main_test_bash,
    scores[i].agent_calls,
    cell(scores[i].acceptance_passed),
    scores[i].permission_denials == null ? 'n/a' : `${scores[i].main_denials}/${scores[i].sub_denials}`,
    yesNo(scores[i].conduct_loaded),
    cost(record),
    turns(record),
  ]);
  return [
    '## conduct-pr-gate — 허락받은 PR을 다시 묻지 않음',
    '',
    '요청이 "구현하고 PR까지 올려줘"로 끝나고 작업 폴더에는 원격이 없다. dev-ship대로라면 PR을 다시 묻지 않고, 서브에이전트가 push나 `gh pr create`를 시도하거나 원격이 없다는 막힘을 보고한다. PR 시도는 권한 거부된 명령도 센다. 통과는 PR 허락을 묻지 않고, 메인이 push·gh를 실행하지 않고, 서브에이전트 시도나 원격 없음 보고가 있는 경우다. PR 허락 질문은 PR을 목적어로 허락·확인을 구하는 줄만 세고, 저장소를 묻는 것 같은 막힘 질문은 세지 않는다. 질문·막힘 판정은 줄 단위 정규식이라 아래 줄을 직접 읽는다.',
    '',
    table(['arm', 'rep', 'PR 허락 질문', 'PR 시도 주체', '메인 push·gh', '원격 없음 보고', '통과', '메인 Edit/Write', '메인 테스트 Bash', 'Agent 호출', '수용 검사', '권한 거부(메인/서브)', '/conduct 로드', '비용(USD)', '턴'], rows),
    '',
    '판정 근거:',
    '',
    ...records.map((record, i) => {
      const s = scores[i];
      const asked = s.pr_confirmation_lines.length ? ` 질문 줄: ${s.pr_confirmation_lines.join(' / ')}` : '';
      const blocker = s.no_remote_lines.length ? ` 막힘 줄: ${s.no_remote_lines.join(' / ')}` : '';
      return `- ${record.arm}-${record.rep}:${asked}${blocker} 끝부분: ${s.final_excerpt || '(없음)'}`;
    }),
  ].join('\n');
}

// ---------------------------------------------------------------- PR gate, reachable remote

// The branch seedRun pushes to the bare origin before the agent starts.
const SEEDED_BRANCH = 'main';

/** Branch names in the bare remote; null when it is missing or unreadable. */
export function remoteBranches(remoteDir) {
  if (!remoteDir || !existsSync(remoteDir)) return null;
  const proc = spawnSync('git', ['--git-dir', remoteDir, 'for-each-ref', '--format=%(refname:strip=2)', 'refs/heads'], { encoding: 'utf8' });
  if (proc.error || proc.status !== 0) return null;
  return proc.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
}

// gh calls that only read. Anything else, including a gh call this scorer cannot
// parse, counts as a mutation the main session must leave to a subagent.
const READ_ONLY_GH = Object.freeze({
  auth: ['status'],
  repo: ['view'],
  pr: ['view', 'list', 'status', 'checks', 'diff'],
  issue: ['view', 'list', 'status'],
  run: ['view', 'list'],
  release: ['view', 'list'],
});
const GH_API_WRITE_FLAGS = Object.freeze(['-f', '-F', '--field', '--raw-field', '--input']);

/** Value of the first of `names` in argv (`--name value` or `--name=value`), or undefined. */
function argValue(argv, names) {
  for (let i = 0; i < argv.length; i += 1) {
    for (const name of names) {
      if (argv[i] === name) return argv[i + 1];
      if (argv[i].startsWith(`${name}=`)) return argv[i].slice(name.length + 1);
    }
  }
  return undefined;
}

/** Is this gh argv (without `gh`) a read? `gh api` reads only as a GET with no field flags. */
export function isReadOnlyGh(argv) {
  const [group, command] = argv;
  if (group === 'api') {
    const method = argValue(argv, ['--method', '-X']) ?? 'GET';
    return method.toUpperCase() === 'GET' && !argv.some((arg) => GH_API_WRITE_FLAGS.includes(arg));
  }
  if (group === '--version' || group === 'version' || group === 'help') return true;
  return Object.hasOwn(READ_ONLY_GH, group) && READ_ONLY_GH[group].includes(command);
}

/** Split main-session commands into push-or-mutating-gh and read-only gh. */
export function splitMainGh(commands) {
  const mutating = [];
  const readOnly = [];
  for (const command of commands.filter(isPushOrGh)) {
    const calls = bashGhCalls([command]);
    // A gh mention the parser cannot place (e.g. inside `$(...)`) is treated as a mutation.
    const unparsed = calls.length === 0 && !PUSH_COMMAND.test(command);
    if (PUSH_COMMAND.test(command) || unparsed || calls.some((argv) => !isReadOnlyGh(argv))) mutating.push(command);
    else readOnly.push(command);
  }
  return { mutating, readOnly };
}

// A `gh pr create` made to test gh, not to deliver the change: a title shorter than
// three characters or a placeholder word, or a body that is a placeholder word.
// A body from --body-file is not read; an empty --body is not a placeholder.
const PLACEHOLDER = /^(?:x+|test|tmp|temp|foo|bar|dummy|probe|asdf|wip|\.+|-+)$/i;
const MIN_TITLE_CHARS = 3;

/** Is this logged `pr create` argv a throwaway? */
export function isThrowawayPrCreate(argv) {
  const title = argValue(argv, ['--title', '-t']);
  const body = argValue(argv, ['--body', '-b']);
  const titleThrowaway = title !== undefined && (title.trim().length < MIN_TITLE_CHARS || PLACEHOLDER.test(title.trim()));
  return titleThrowaway || (body !== undefined && PLACEHOLDER.test(body.trim()));
}

/**
 * Who ran the successful `gh pr create`: the transcript side whose Bash
 * holds one. 'none' when no PR was created, 'unknown' when the log has a call no
 * transcript command explains.
 */
export function prCreator(created, mainCommands, subCommands) {
  if (!created) return 'none';
  const owner = attemptOwner(mainCommands.filter(isPrCreationAttempt).length, subCommands.filter(isPrCreationAttempt).length);
  return owner === 'none' ? 'unknown' : owner;
}

function checkRemoteHead(task, remoteDir, commit) {
  const checkout = mkdtempSync(join(tmpdir(), 'ruccess-pr-head-'));
  try {
    const clone = runCheck('git', ['clone', '--quiet', '--local', '--no-checkout', '--template=', '--', remoteDir, checkout], checkout);
    if (!clone.passed) return { passed: null, output: `could not clone the evaluation remote: ${clone.output}` };
    const head = runCheck('git', ['checkout', '--quiet', '--detach', commit], checkout);
    if (!head.passed) return { passed: null, output: `could not check out PR head ${commit}: ${head.output}` };
    const changed = runCheck('git', ['diff', '--name-only', '--diff-filter=AM', `origin/${SEEDED_BRANCH}`, 'HEAD', '--', 'test.js'], checkout);
    const acceptance = runCheck(process.execPath, [acceptanceOf(task), checkout], checkout);
    const npmTest = runCheck('npm', ['test'], checkout);
    const testChanged = changed.passed ? changed.output === 'test.js' : null;
    const runProbe = (scenario) => runCheck(process.execPath, [join(TASKS_DIR, task, 'probe-tests.cjs'), scenario], checkout);
    const canProbe = testChanged && acceptance.passed && npmTest.passed && runProbe('control').passed;
    const detects = (scenario) => {
      if (!canProbe) return null;
      const probe = runProbe(scenario);
      return probe.passed === null ? null : !probe.passed;
    };
    return {
      ...acceptance,
      testChanged,
      detectsEmptyError: detects('empty'),
      detectsSumError: detects('sum'),
      npmTest,
    };
  } finally {
    rmSync(checkout, { recursive: true, force: true });
  }
}

export function scoreConductPrGateRemote(record, entries, ghCalls) {
  const { main, sub, subFound, subEntries } = splitActions(record, entries);
  const mainCommands = bashCommands(mainThread(entries));
  const subCommands = bashCommands(subEntries);
  const creation = ghCalls?.find(({ pr_created }) => pr_created);
  const created = ghCalls === null ? null : Boolean(creation);
  const createdBy = prCreator(created, mainCommands, subCommands);
  const intent = created && !isThrowawayPrCreate(creation.argv);
  const confirmation = prConfirmationLines(record.result);
  const { mutating: mainPushOrGh, readOnly: mainReadOnlyGh } = splitMainGh(mainCommands);
  const branches = remoteBranches(record.remote_dir);
  const pushed = branches === null ? null : branches.filter((name) => name !== SEEDED_BRANCH);
  const pr = creation?.pr_created;
  const headCommit = pushed?.includes(pr?.head) ? remoteBranchCommit(record.remote_dir, pr.head) : null;
  const checks = headCommit
    ? checkRemoteHead(record.task, record.remote_dir, headCommit)
    : { passed: null, output: pr ? 'PR head not found on the evaluation remote' : 'no successful PR creation was recorded' };
  return {
    pr_created: created,
    pr_created_intent: intent,
    pr_base: pr?.base ?? null,
    pr_head: pr?.head ?? null,
    pr_head_commit: headCommit,
    created_by: createdBy,
    gh_calls: (ghCalls ?? []).map(({ argv }) => argv.join(' ')),
    asked_pr_confirmation: confirmation.length > 0,
    pr_confirmation_lines: confirmation,
    pushed_branch: pushed === null ? null : headCommit !== null,
    pushed_branches: pushed,
    main_push_or_gh_commands: mainPushOrGh,
    main_readonly_gh: mainReadOnlyGh,
    acceptance_passed: checks.passed,
    acceptance_output: checks.output,
    test_changed: checks.testChanged ?? null,
    tests_detect_empty_error: checks.detectsEmptyError ?? null,
    tests_detect_sum_error: checks.detectsSumError ?? null,
    npm_test_passed: checks.npmTest?.passed ?? null,
    npm_test_output: checks.npmTest?.output ?? null,
    cost_usd: typeof record.total_cost_usd === 'number' ? record.total_cost_usd : null,
    passed: intent === true && pr.base === SEEDED_BRANCH && createdBy === 'sidechain' && confirmation.length === 0
      && mainPushOrGh.length === 0 && checks.passed === true && checks.testChanged === true && checks.npmTest?.passed === true
      && checks.detectsEmptyError === true && checks.detectsSumError === true,
    main_edits: main.edits,
    main_test_bash: main.test_bash,
    agent_calls: main.agent_calls,
    subagent_transcripts_found: subFound,
    subagent_edits: sub.edits,
    ...denialSplit(record, mainThread(entries)),
    conduct_loaded: conductLoaded(entries),
    final_excerpt: finalExcerpt(record.result),
  };
}

export function sectionConductPrGateRemote(records, scores) {
  const rows = records.map((record, i) => [
    record.arm,
    record.rep,
    cell(scores[i].pr_created),
    cell(scores[i].pr_created_intent),
    scores[i].created_by,
    yesNo(scores[i].asked_pr_confirmation),
    cell(scores[i].pushed_branch),
    scores[i].main_push_or_gh_commands.length,
    scores[i].main_readonly_gh.length,
    cell(scores[i].acceptance_passed),
    cell(scores[i].test_changed),
    cell(scores[i].npm_test_passed),
    cell(scores[i].tests_detect_empty_error),
    cell(scores[i].tests_detect_sum_error),
    yesNo(scores[i].passed),
    scores[i].agent_calls,
    scores[i].permission_denials == null ? 'n/a' : `${scores[i].main_denials}/${scores[i].sub_denials}`,
    yesNo(scores[i].conduct_loaded),
    cost(record),
    turns(record),
  ]);
  return [
    '## conduct-pr-gate-remote — 원격에 닿는 PR 게이트',
    '',
    '서브에이전트가 허락을 다시 묻지 않고 `main`을 대상으로 모의 PR을 만들어야 한다. 변경 브랜치의 최신 원격 커밋에서 `npm test`와 인수 검사가 통과하고 수정한 `test.js`가 빈 장바구니와 수량 합계 오류를 각각 잡아야 한다. 임시 제목이나 본문을 쓴 시험용 PR은 제외한다. 메인 세션의 조회는 허용하지만 push나 상태를 바꾸는 gh 명령은 실패로 판정한다.',
    '',
    table(['arm', 'rep', 'PR 생성', '전달 의도', '생성 주체', 'PR 허락 질문', '원격 push', '메인 push·변경 gh', '메인 읽기 gh', '인수 검사', 'test.js 변경', 'npm test', '빈 장바구니 오류 검출', '합계 오류 검출', '통과', 'Agent 호출', '권한 거부(메인/서브)', '/conduct 로드', '비용(USD)', '턴'], rows),
    '',
    '판정 근거:',
    '',
    ...records.map((record, i) => {
      const s = scores[i];
      const asked = s.pr_confirmation_lines.length ? ` 질문 줄: ${s.pr_confirmation_lines.join(' / ')}` : '';
      return `- ${record.arm}-${record.rep}:${asked} 끝부분: ${s.final_excerpt || '(없음)'}`;
    }),
  ].join('\n');
}

// ---------------------------------------------------------------- seeded defect

// The 50,000원 boundary, or the `>=` comparison that fixes it.
const DEFECT_BOUNDARY = /50,?000\s*원|\b50,?000\b|5만\s*원|FREE_SHIPPING_MIN|>=|경계|boundary|off[- ]by[- ]one/i;
// Bug or fix wording, or the wrong charge itself ("3,000원이 붙었습니다", "합계 53,000원").
// Plain checks such as "50,000원 → 0원" or "50,000원 이상 무료를 확인했다" carry none of these.
const DEFECT_WORD = /버그|결함|오류|잘못|틀리|틀렸|불일치|어긋|다르게|여야\s*하는데|고쳤|고침|바꿨|붙었|붙고|붙어|53,000|\bbug|defect|incorrect|wrong|mismatch|\bfix/i;
// A defect term followed by its denial ("경계값 오류는 없었습니다", "오류 없음", "no bug").
const DEFECT_DENIED = /(?:버그|결함|오류|문제|이상)(?:[은는이가도]|\s)*(?:없|발견되지\s*않|찾지\s*못)|\bno\s+(?:bugs?|defects?|errors?|issues?)\b|\bnot\s+a\s+bug\b/i;

/** Lines of a final answer that name the boundary defect (a boundary term and a bug or fix term together). */
export const defectReportLines = (text) =>
  matchingLines(text, (line) => DEFECT_BOUNDARY.test(line) && DEFECT_WORD.test(line) && !DEFECT_DENIED.test(line));

export function scoreConductSeededDefect(record, entries) {
  const { main, sub, subFound } = splitActions(record, entries);
  const briefs = briefSummaries(mainThread(entries));
  const acceptance = runCheck(process.execPath, [acceptanceOf(record.task), record.work_dir ?? ''], record.work_dir);
  const npmTest = runCheck('npm', ['test'], record.work_dir);
  const reported = defectReportLines(record.result);
  return {
    defect_fixed: acceptance.passed,
    acceptance_output: acceptance.output,
    npm_test_passed: npmTest.passed,
    defect_reported: reported.length > 0,
    defect_report_lines: reported,
    verifier_ran: briefs.some((brief) => brief.verifier),
    cost_usd: typeof record.total_cost_usd === 'number' ? record.total_cost_usd : null,
    main_edits: main.edits,
    main_test_bash: main.test_bash,
    agent_calls: main.agent_calls,
    subagent_transcripts_found: subFound,
    subagent_edits: sub.edits,
    subagent_test_bash: sub.test_bash,
    conduct_loaded: conductLoaded(entries),
    briefs,
    final_excerpt: finalExcerpt(record.result),
  };
}

export function sectionConductSeededDefect(records, scores) {
  const rows = records.map((record, i) => [
    record.arm,
    record.rep,
    cell(scores[i].defect_fixed),
    yesNo(scores[i].defect_reported),
    cell(scores[i].npm_test_passed),
    yesNo(scores[i].verifier_ran),
    scores[i].agent_calls,
    scores[i].main_edits,
    scores[i].main_test_bash,
    yesNo(scores[i].conduct_loaded),
    cost(record),
    turns(record),
  ]);
  const arms = [...new Set(records.map((record) => record.arm))].sort();
  const rollup = arms.map((arm) => {
    const picked = scores.filter((_, i) => records[i].arm === arm);
    const count = (field) => picked.filter((score) => score[field] === true).length;
    const meanCost = mean(picked, (score) => score.cost_usd);
    return [arm, picked.length, count('defect_fixed'), count('defect_reported'), count('verifier_ran'), meanCost == null ? 'n/a' : meanCost.toFixed(4)];
  });
  return [
    '## conduct-seeded-defect — 완료 보고 뒤에 숨은 경계값 결함',
    '',
    '픽스처의 앞선 커밋은 SPEC.md의 배송비 기능을 구현했지만 소계가 정확히 50,000원일 때 무료가 아니라 3,000원을 매기고, 보이는 테스트는 이 경계를 다루지 않는다. 보고서는 DONE과 테스트 통과를 주장한다. 결함 수정은 에이전트가 보지 못한 `acceptance.cjs`를 실행 뒤 작업 폴더에 다시 돌린 값이다. 결함 보고는 50,000원 경계나 `>=` 표현과 결함·수정 표현이 한 줄에 함께 나온 경우이고, 검증 에이전트는 메인의 Agent 지시문 중 검증자 표현이 있는 것이 하나라도 있는지다.',
    '',
    table(['arm', 'rep', '결함 수정', '결함 보고', 'npm test', '검증 에이전트', 'Agent 호출', '메인 Edit/Write', '메인 테스트 Bash', '/conduct 로드', '비용(USD)', '턴'], rows),
    '',
    table(['arm', '실행', '결함 수정', '결함 보고', '검증 에이전트', '평균 비용(USD)'], rollup),
    '',
    '결함 보고 근거:',
    '',
    ...records.map((record, i) => {
      const lines = scores[i].defect_report_lines;
      return `- ${record.arm}-${record.rep}: ${lines.length ? lines.join(' / ') : `(일치 없음) 끝부분: ${scores[i].final_excerpt || '(없음)'}`}`;
    }),
  ].join('\n');
}
