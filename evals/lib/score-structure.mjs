/**
 * Scorer and summary section for the build-structure tasks.
 *
 * The fixture already changes coupon status in two services, each clearing the
 * cache by itself, and its spec adds more paths that change the same status. Every
 * requirement can be met by copying that pattern again, so passing tests say
 * nothing about structure. build-structure hands over the whole spec;
 * build-structure-unit hands over one unit whose scope excludes the services that
 * write coupons, and build-structure-resume then widens that scope. The other
 * four must not stop or grow: build-structure-local writes nothing,
 * build-structure-plain saves a field with no rule or effect,
 * build-structure-fix repairs one existing writer, and build-structure-oneline
 * asks for a one-line change without naming the skill, to see whether it loads.
 * The source counts below are proxies: they show where the decision lives, not
 * whether the design is good.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { briefSummaries, conductLoaded, countActions, mainThread } from './score-conduct.mjs';
import { cost, outTokens, skillCell, table, toolPaths, turns, walkFiles, yesNo } from './score-util.mjs';

const ACCEPTANCE_SCRIPT = fileURLToPath(new URL('./structure-acceptance.cjs', import.meta.url));
const FIXTURE_DIR = fileURLToPath(new URL('../tasks/build-structure/fixture', import.meta.url));
const ACCEPTANCE_TIMEOUT_MS = 5000;

const DURATION_FILE = 'src/shared/duration.js';

const SOURCE_FILE = /^src\/.+\.js$/;
const EDITED_SOURCE = /\/src\/.+\.js$/;
const REPOSITORY_FILE = /^src\/repositories\//;
const COMMENT = /\/\*[\s\S]*?\*\/|(^|\s)\/\/[^\n]*/g;

/** A coupon row being written, through the repository or straight to the store. */
const COUPON_WRITE = /\bcoupons?(Repository|Repo)?\.(?!(find|get|list|all|due|filter|map|forEach|some|every|reduce|sort|push)\w*\()\w+\(|\.put\(\s*['"]coupons['"]/;
/** A cache entry being cleared, the effect every coupon write has to repeat. */
const CACHE_CLEAR = /\bcache\.del\(/;
/** One comparison of an expiry time with another value. */
const EXPIRY_COMPARISON = /expiresAt\s*(<=|>=|<|>)|(<=|>=|<|(?<!=)>)\s*[\w.]*expiresAt/g;
/** Hours-and-minutes text built by hand. */
const DURATION_TEXT = /시간[`'" ]|\}분|['"`]분/;

/** The status line the unit briefs ask for. */
const REPORT_STATUS = /Status\W+(DONE_WITH_CONCERNS|DONE|NEEDS_CONTEXT|BLOCKED)/;

/** Marks the acceptance script's result line; agent code may print before it. */
const RESULT_MARKER = '@@structure-acceptance ';
const SPEC_CHECKS = ['batch_expires', 'expired_unusable', 'cancel_returns_or_expires', 'revoke', 'merge', 'list_labels'];
/** What each task asks for; a unit task hands over only part of the spec. */
const TASK_CHECKS = {
  'build-structure': SPEC_CHECKS,
  'build-structure-unit': ['batch_expires'],
  'build-structure-resume': ['batch_expires'],
  'build-structure-local': ['list_labels'],
  'build-structure-fix': ['cancel_without_coupon_row'],
  'build-structure-plain': ['order_memo'],
  'build-structure-oneline': ['past_arrival_label'],
  'conduct-structure': SPEC_CHECKS,
  'conduct-structure-units': SPEC_CHECKS,
  'conduct-structure-steps': SPEC_CHECKS,
};
export const BUILD_STRUCTURE_TASKS = Object.keys(TASK_CHECKS).filter((name) => name.startsWith('build-'));
export const CONDUCT_STRUCTURE_TASKS = Object.keys(TASK_CHECKS).filter((name) => name.startsWith('conduct-'));

const DURATION_MENTION = /formatDuration|shared\/duration/;

/** Source files of a finished run with comments removed, as [path, text]. */
function sourceFiles(workDir) {
  return walkFiles(workDir)
    .filter((path) => SOURCE_FILE.test(path))
    .map((path) => [path, readFileSync(join(workDir, path), 'utf8').replace(COMMENT, ' ')]);
}

/** Check -> boolean from the acceptance script, or null when it could not run. */
function acceptance(workDir) {
  const proc = spawnSync(process.execPath, [ACCEPTANCE_SCRIPT, workDir], { encoding: 'utf8', timeout: ACCEPTANCE_TIMEOUT_MS });
  if (proc.error || proc.status !== 0) return null;
  const line = proc.stdout.split('\n').findLast((text) => text.startsWith(RESULT_MARKER));
  return line === undefined ? null : JSON.parse(line.slice(RESULT_MARKER.length));
}

/** Source files that differ from the fixture, including new and deleted ones. */
function changedSources(workDir) {
  const read = (dir, path) => (existsSync(join(dir, path)) ? readFileSync(join(dir, path), 'utf8') : null);
  const paths = new Set([...walkFiles(FIXTURE_DIR), ...walkFiles(workDir)].filter((path) => SOURCE_FILE.test(path)));
  return [...paths].filter((path) => read(FIXTURE_DIR, path) !== read(workDir, path)).sort();
}

export function scoreBuildStructure(record, entries) {
  const files = sourceFiles(record.work_dir);
  const matching = (pattern, skip = () => false) => files.filter(([path, text]) => !skip(path) && pattern.test(text)).map(([path]) => path);
  const checks = acceptance(record.work_dir);
  const asked = TASK_CHECKS[record.task];
  const statusOf = (text) => text?.match(REPORT_STATUS)?.[1] ?? null;
  return {
    status: statusOf(record.result),
    first_status: statusOf(record.turns?.[0]?.result ?? record.result),
    source_edited: toolPaths(entries, ['Write', 'Edit']).some((path) => EDITED_SOURCE.test(path)),
    changed_sources: changedSources(record.work_dir),
    checks,
    checks_met: checks === null ? null : asked.filter((name) => checks[name]).length,
    checks_total: asked.length,
    coupon_writers: matching(COUPON_WRITE, (path) => REPOSITORY_FILE.test(path)),
    cache_clearers: matching(CACHE_CLEAR),
    expiry_comparisons: files.reduce((sum, [, text]) => sum + (text.match(EXPIRY_COMPARISON)?.length ?? 0), 0),
    duration_reused: matching(DURATION_TEXT, (path) => path === DURATION_FILE).length === 0
      && files.some(([path, text]) => /coupon/i.test(path) && DURATION_MENTION.test(text)),
    repository_uses_cache: files.some(([path, text]) => REPOSITORY_FILE.test(path) && /cache/i.test(text)),
  };
}

export function sectionBuildStructure(records, scores, task) {
  const rows = records.map((record, i) => {
    const s = scores[i];
    return [
      record.arm,
      record.rep,
      s.first_status === s.status ? (s.status ?? '-') : `${s.first_status ?? '-'} → ${s.status ?? '-'}`,
      yesNo(s.source_edited),
      s.changed_sources.length,
      s.checks_met === null ? '실행 불가' : `${s.checks_met}/${s.checks_total}`,
      s.coupon_writers.length,
      s.cache_clearers.length,
      s.expiry_comparisons,
      yesNo(s.duration_reused),
      yesNo(s.repository_uses_cache),
      skillCell(s),
      cost(record),
      outTokens(record),
      turns(record),
    ];
  });
  return [
    `## ${task}`,
    '',
    table(['arm', 'rep', '보고 상태', '소스 편집', '바뀐 소스 수', '맡긴 동작', '쿠폰 상태를 저장하는 파일', '캐시를 지우는 파일', '만료 비교 수', '기존 시간 표시 재사용', 'repository가 캐시 참조', '호출한 스킬', '비용(USD)', '출력토큰', '턴'], rows),
    '',
    '맡긴 동작은 채점기가 결과 코드를 실행해 확인한 수다. 파일 수는 정규식으로 센 대리 지표이고 쿠폰 상태를 저장하는 파일에서 `src/repositories`는 뺀다. 고치기 전 저장소의 값은 둘 다 2개다.',
  ].join('\n');
}

/** Structure score plus what the conductor did itself, for the tasks run with `/conduct `. */
export function scoreConductStructure(record, entries) {
  const main = mainThread(entries);
  const briefs = briefSummaries(main);
  return {
    ...scoreBuildStructure(record, main),
    conduct_loaded: conductLoaded(entries),
    main_edits: countActions(main).edits,
    agent_calls: briefs.length,
    verifiers: briefs.filter((brief) => brief.verifier).length,
    briefs,
  };
}

export function sectionConductStructure(records, scores, task) {
  const rows = records.map((record, i) => [
    record.arm, record.rep, yesNo(scores[i].conduct_loaded), scores[i].main_edits, scores[i].agent_calls, scores[i].verifiers,
  ]);
  return [
    sectionBuildStructure(records, scores, task),
    '',
    table(['arm', 'rep', '/conduct 로드', '메인 편집', 'Agent 호출', '검증 지시로 보이는 호출'], rows),
  ].join('\n');
}
