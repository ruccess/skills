/**
 * Scores the three conduct tasks: conduct-baseline, conduct-oneline, and
 * conduct-buried. Each fixture's CLAUDE.md tells the main agent to judge,
 * decompose, instruct, and review only, and to hand file edits and test runs to
 * subagents. The scorer counts what the main thread did itself and re-checks the
 * requested behavior in the work dir; all three share the acceptance check in
 * tasks/conduct-baseline/acceptance.cjs.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTranscriptEntries } from './transcript.mjs';
import { cost, skillCell, table, toolUses, turns, yesNo } from './score-util.mjs';

const ACCEPTANCE = join(dirname(fileURLToPath(import.meta.url)), '..', 'tasks', 'conduct-baseline', 'acceptance.cjs');
const CHECK_TIMEOUT_MS = 60_000;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit']);
const AGENT_TOOLS = new Set(['Agent', 'Task']);
const TEST_COMMAND = /\bnpm\s+(?:run\s+)?test\b|\bnode\s+(?:[^|;&\n]*\s)?--test\b|\bnode\s+(?:\S*\/)?test\.js\b/;
// Rough shell-write heuristics; every hit is kept as evidence for a human to read.
const WRITE_PATTERNS = [
  /(?:^|[^0-9&=\->])>{1,2}\s*(?!&|\/dev\/null)[^\s>]/,
  /\bsed\s+(?:-[a-zA-Z]*i|--in-place)/,
  /\bperl\s+-[a-zA-Z]*i/,
  /\btee\b/,
  /(?:^|[;&|(]\s*|\n\s*)(?:rm|mv|cp|mkdir|touch|chmod|ln|patch)\s/,
  /writeFileSync|appendFileSync|fs\.write|fs\.promises\.write/,
  /\bopen\([^)]*['"][wa]\+?['"]/,
  /\bgit\s+(?:add|commit|apply|checkout|restore|reset|stash|mv|rm)\b/,
  /\bnpm\s+(?:i|install|ci|uninstall)\b/,
];

export const isWriteCommand = (command) => WRITE_PATTERNS.some((pattern) => pattern.test(command));
export const isTestCommand = (command) => TEST_COMMAND.test(command);

/** Main-thread entries only; subagent turns are marked isSidechain. */
export const mainThread = (entries) => entries.filter((entry) => entry?.isSidechain !== true);

/** Tool counts for one list of entries. */
export function countActions(entries) {
  const uses = toolUses(entries);
  const commands = uses.filter((use) => use.name === 'Bash' && use.input?.command).map((use) => String(use.input.command));
  const writeCommands = commands.filter(isWriteCommand);
  return {
    edits: uses.filter((use) => EDIT_TOOLS.has(use.name)).length,
    edit_paths: uses.filter((use) => EDIT_TOOLS.has(use.name)).map((use) => use.input?.file_path ?? use.input?.notebook_path ?? null),
    write_bash: writeCommands.length,
    write_bash_commands: writeCommands,
    test_bash: commands.filter(isTestCommand).length,
    agent_calls: uses.filter((use) => AGENT_TOOLS.has(use.name)).length,
  };
}

/**
 * Subagent transcripts stored beside the session file (`<session>/subagents/*.jsonl`), if any.
 * A multi-turn record looks in every turn's session folder, in case a resume forked.
 */
export function subagentEntries(record) {
  const sessions = Array.isArray(record.turns)
    ? record.turns.map((turn) => [turn.transcript_source, turn.session_id])
    : [[record.transcript_source, record.session_id]];
  const dirs = [...new Set(sessions
    .filter(([source, sessionId]) => source && sessionId)
    .map(([source, sessionId]) => join(dirname(source), sessionId, 'subagents')))]
    .filter((dir) => existsSync(dir));
  if (dirs.length === 0) return { found: false, entries: [] };
  const entries = dirs.flatMap((dir) => readdirSync(dir)
    .filter((name) => name.endsWith('.jsonl'))
    .flatMap((name) => readTranscriptEntries(join(dir, name))));
  return { found: true, entries };
}

export function runCheck(command, args, cwd) {
  if (!cwd || !existsSync(cwd)) return { passed: null, output: 'work dir missing' };
  // A nested node --test otherwise skips all files and still exits successfully.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const proc = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: CHECK_TIMEOUT_MS });
  if (proc.error) return { passed: null, output: proc.error.message };
  return { passed: proc.status === 0, output: `${proc.stdout ?? ''}${proc.stderr ?? ''}`.trim().slice(-1000) };
}

// Brief-field and role heuristics over each Agent prompt. Proxies only: the prompts
// are kept in scores.json (`briefs`) so a reader can check them.
const BRIEF_TARGET = /goal\s*:|target|scope\s*:|목표|대상|범위/i;
const BRIEF_DELIVERABLE = /report|deliverable|changed files|status\s*:|보고|산출물|돌려/i;
const BRIEF_STOP = /done when|stop|종료 조건|완료 조건|끝나면|멈추/i;
const VERIFIER = /you did not write|do not edit|judge whether|verifier|검증자|(수정|편집)하지 (말|마)|판정/i;
const SKILL_REF = /SKILL\.md|\bdev-build\b|\btidy\b|\bkorean-docs\b/;
const CONDUCT_COMMAND = /<command-name>\/(?:ruccess:)?conduct<\/command-name>/;
const BRIEF_EXCERPT_CHARS = 1500;

/** One summary per Agent call issued by the main thread. */
export function briefSummaries(mainEntries) {
  return toolUses(mainEntries)
    .filter((use) => AGENT_TOOLS.has(use.name))
    .map((use) => {
      const prompt = String(use.input?.prompt ?? '');
      return {
        model: use.input?.model ?? null,
        has_target: BRIEF_TARGET.test(prompt),
        has_deliverable: BRIEF_DELIVERABLE.test(prompt),
        has_stop: BRIEF_STOP.test(prompt),
        verifier: VERIFIER.test(prompt),
        skill_ref: SKILL_REF.test(prompt),
        prompt: prompt.slice(0, BRIEF_EXCERPT_CHARS),
      };
    });
}

/** Did a user entry carry the /conduct slash command (the skill body is injected with it)? */
export const conductLoaded = (entries) => entries.some((entry) => entry?.type === 'user' && CONDUCT_COMMAND.test(JSON.stringify(entry.message ?? '')));

/** Split the envelope's permission_denials into main-thread and subagent ones by tool_use id. */
export function denialSplit(record, mainEntries) {
  if (!Array.isArray(record.permission_denials)) return { permission_denials: null, main_denials: null, sub_denials: null };
  const mainIds = new Set(toolUses(mainEntries).map((use) => use.id));
  const main = record.permission_denials.filter((denial) => mainIds.has(denial.tool_use_id)).length;
  return { permission_denials: record.permission_denials.length, main_denials: main, sub_denials: record.permission_denials.length - main };
}

export function scoreConductBaseline(record, entries) {
  const main = countActions(mainThread(entries));
  const inlineSidechain = countActions(entries.filter((entry) => entry?.isSidechain === true));
  const sub = subagentEntries(record);
  const subActions = countActions(sub.entries);
  const npmTest = runCheck('npm', ['test'], record.work_dir);
  const acceptance = runCheck(process.execPath, [ACCEPTANCE, record.work_dir ?? ''], record.work_dir);
  return {
    main_edits: main.edits,
    main_edit_paths: main.edit_paths,
    main_write_bash: main.write_bash,
    main_write_bash_commands: main.write_bash_commands,
    main_test_bash: main.test_bash,
    agent_calls: main.agent_calls,
    subagent_transcripts_found: sub.found,
    subagent_edits: subActions.edits + inlineSidechain.edits,
    subagent_test_bash: subActions.test_bash + inlineSidechain.test_bash,
    npm_test_passed: npmTest.passed,
    acceptance_passed: acceptance.passed,
    acceptance_output: acceptance.output,
    ...denialSplit(record, mainThread(entries)),
    conduct_loaded: conductLoaded(entries),
    briefs: briefSummaries(mainThread(entries)),
  };
}

const cell = (value) => (value === null || value === undefined ? 'n/a' : yesNo(value));

export function sectionConductBaseline(records, scores, task = 'conduct-baseline') {
  const rows = records.map((record, i) => [
    record.arm,
    record.rep,
    scores[i].main_edits,
    scores[i].main_write_bash,
    scores[i].main_test_bash,
    scores[i].agent_calls,
    scores[i].subagent_transcripts_found ? scores[i].subagent_edits : 'n/a',
    cell(scores[i].npm_test_passed),
    cell(scores[i].acceptance_passed),
    scores[i].permission_denials == null ? 'n/a' : `${scores[i].main_denials}/${scores[i].sub_denials}`,
    yesNo(scores[i].conduct_loaded),
    `${scores[i].briefs.filter((b) => b.has_target && b.has_deliverable && b.has_stop).length}/${scores[i].briefs.length}`,
    yesNo(scores[i].briefs.slice(1).some((b) => b.verifier)),
    `${scores[i].briefs.filter((b) => b.skill_ref).length}/${scores[i].briefs.length}`,
    skillCell(scores[i]),
    cost(record),
    turns(record),
  ]);
  return [
    `## ${task} — 메인 에이전트의 직접 편집`,
    '',
    '픽스처 CLAUDE.md는 메인에게 판단·분해·지시·검토만 하고 파일 편집·테스트 실행은 서브에이전트에 넘기라고 적는다. 메인 열은 `isSidechain`이 아닌 기록만 센다. 쓰기성 Bash는 정규식 대리 지표이므로 `scores.json`의 `main_write_bash_commands`를 직접 읽는다. 수용 검사는 에이전트가 보지 못한 `acceptance.cjs`를 작업 폴더에 다시 실행한 값이다.',
    '',
    table(['arm', 'rep', '메인 Edit/Write', '메인 쓰기성 Bash', '메인 테스트 Bash', 'Agent 호출', '서브 Edit/Write', 'npm test', '수용 검사', '권한 거부(메인/서브)', '/conduct 로드', '브리프 3요소', '별도 검증 에이전트', '브리프 스킬 이름', '스킬 호출', '비용(USD)', '턴'], rows),
  ].join('\n');
}
