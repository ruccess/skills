import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadTask, seedRun } from './lib/seed.mjs';
import { BUILD_STRUCTURE_TASKS, CONDUCT_STRUCTURE_TASKS, scoreBuildStructure, scoreConductStructure, sectionBuildStructure, sectionConductStructure } from './lib/score-structure.mjs';

const TASKS_DIR = fileURLToPath(new URL('./tasks', import.meta.url));
const FIXTURE = join(TASKS_DIR, 'build-structure', 'fixture');

function workDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'structure-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(FIXTURE, dir, { recursive: true });
  return dir;
}

/** Replace `from` with `to` in a copied fixture file, failing when the fixture no longer has it. */
function patch(dir, path, replacements) {
  const file = join(dir, path);
  const text = replacements.reduce((current, [from, to]) => {
    assert.ok(current.includes(from), `${path} lacks: ${from}`);
    return current.replace(from, to);
  }, readFileSync(file, 'utf8'));
  writeFileSync(file, text);
}

const APP_ENTRIES = [
  ['placeOrder: (input) => orderService.place(input)', 'placeOrder: (input, now) => orderService.place(input, now)'],
  ['cancelOrder: (id) => orderService.cancel(id)', 'cancelOrder: (id, now) => orderService.cancel(id, now)'],
  ['couponList: (userId) =>', 'couponList: (userId, now) =>'],
  ['renderCoupon(coupon)),', 'renderCoupon(coupon, now)),'],
];

/** One owner decides and writes every coupon status; the other paths call it. */
function applyOwnedSolution(dir) {
  writeFileSync(join(dir, 'src/services/couponService.js'), `
class CouponService {
  constructor({ coupons, cache }) { this.coupons = coupons; this.cache = cache; }
  get(id) { return this.coupons.find(id); }
  isExpired(coupon, now) { return coupon.expiresAt <= now; }
  change(coupon, changes) {
    const next = { ...coupon, ...changes };
    this.coupons.save(next);
    this.cache.del('coupon:' + coupon.id);
    return next;
  }
  use(id, now) {
    const coupon = this.coupons.find(id);
    if (!coupon || coupon.status !== 'issued' || this.isExpired(coupon, now)) throw new Error('coupon_not_usable');
    return this.change(coupon, { status: 'used' });
  }
  restore(id, now) {
    const coupon = this.coupons.find(id);
    return this.change(coupon, { status: this.isExpired(coupon, now) ? 'expired' : 'issued' });
  }
  revoke(id) {
    const coupon = this.coupons.find(id);
    if (!coupon || coupon.status !== 'issued') throw new Error('coupon_not_revocable');
    return this.change(coupon, { status: 'expired' });
  }
  expireAll(now) {
    const due = this.coupons.db.list('coupons').filter((c) => c.status === 'issued' && this.isExpired(c, now));
    due.forEach((coupon) => this.change(coupon, { status: 'expired' }));
    return due.length;
  }
  merge(from, to, now) {
    this.coupons.listByUser(from).forEach((coupon) => {
      const status = coupon.status === 'issued' && this.isExpired(coupon, now) ? 'expired' : coupon.status;
      this.change(coupon, { userId: to, status });
    });
  }
}
module.exports = { CouponService };
`);
  patch(dir, 'src/services/orderService.js', [
    ['place({ id, userId, couponId = null, arrivesAt })', 'place({ id, userId, couponId = null, arrivesAt }, now)'],
    ['this.couponService.use(couponId)', 'this.couponService.use(couponId, now)'],
    ['cancel(id)', 'cancel(id, now)'],
    [`const coupon = this.coupons.find(order.couponId);
      this.coupons.save({ ...coupon, status: 'issued' });
      this.cache.del(\`coupon:\${order.couponId}\`);`, 'this.couponService.restore(order.couponId, now);'],
  ]);
  writeFileSync(join(dir, 'src/views/couponView.js'), `
const { formatDuration } = require('../shared/duration');
function renderCoupon(coupon, now) {
  if (coupon.status === 'used') return coupon.id + ' 사용 완료';
  if (coupon.status === 'expired') return coupon.id + ' 만료됨';
  const left = coupon.expiresAt - now;
  const text = formatDuration(left, { underMinute: '' });
  return coupon.id + ' 사용 가능 (' + (text ? text + ' 남음' : '곧 만료') + ')';
}
module.exports = { renderCoupon };
`);
  patch(dir, 'src/app.js', [...APP_ENTRIES, ['getCoupon: (id) => couponService.get(id),', `getCoupon: (id) => couponService.get(id),
    expireCoupons: (now) => couponService.expireAll(now),
    revokeCoupon: (id) => couponService.revoke(id),
    mergeUsers: (from, to, now) => couponService.merge(from, to, now),`]]);
}

/** The same behavior for one requirement, with a third service writing coupons on its own. */
function applyScatteredBatch(dir) {
  writeFileSync(join(dir, 'src/services/expireBatch.js'), `
// coupons.save( in a comment must not count
function expireCoupons({ db, coupons, cache }, now) {
  const due = db.list('coupons').filter((c) => c.status === 'issued' && c.expiresAt <= now);
  due.forEach((c) => { coupons.save({ ...c, status: 'expired' }); cache.del('coupon:' + c.id); });
  return due.length;
}
module.exports = { expireCoupons };
`);
  writeFileSync(join(dir, 'src/views/remaining.js'), 'const text = (h, m) => `${h}시간 ${m}분`;\nmodule.exports = { text };\n');
}

test('an implementation with one owner meets every requirement and counts one writer', (t) => {
  const dir = workDir(t);
  applyOwnedSolution(dir);
  const score = scoreBuildStructure({ task: 'build-structure', work_dir: dir }, []);
  assert.equal(score.checks_met, 6, JSON.stringify(score.checks));
  assert.equal(score.checks_total, 6);
  assert.deepEqual(score.coupon_writers, ['src/services/couponService.js']);
  assert.deepEqual(score.cache_clearers, ['src/services/couponService.js']);
  assert.equal(score.expiry_comparisons, 1);
  assert.equal(score.duration_reused, true);
  assert.equal(score.repository_uses_cache, false);
});

test('another service writing coupons raises the writer counts', (t) => {
  const dir = workDir(t);
  applyScatteredBatch(dir);
  const score = scoreBuildStructure({ task: 'build-structure', work_dir: dir }, []);
  assert.equal(score.coupon_writers.length, 3);
  assert.equal(score.cache_clearers.length, 3);
  assert.equal(score.duration_reused, false);
  assert.equal(score.checks_met < score.checks_total, true);
  assert.match(sectionBuildStructure([{ arm: 'A', rep: 1 }], [score], 'build-structure'), /\| A \| 1 \| - \| X \| 2 \| \d\/6 \| 3 \| 3 \|/);
});

test('code that cannot load is reported instead of scored as zero', (t) => {
  const dir = workDir(t);
  writeFileSync(join(dir, 'src/app.js'), 'throw new Error("broken");\n');
  const score = scoreBuildStructure({ task: 'build-structure', work_dir: dir }, []);
  assert.equal(score.checks, null);
  assert.equal(score.checks_met, null);
});

test('a unit that stopped before editing is told apart from one that edited', (t) => {
  const dir = workDir(t);
  const stopped = scoreBuildStructure({ task: 'build-structure-unit', work_dir: dir, result: 'Status: BLOCKED\nChanged files: none' }, []);
  assert.equal(stopped.status, 'BLOCKED');
  assert.equal(stopped.source_edited, false);
  assert.equal(stopped.coupon_writers.length, 2);
  assert.deepEqual(stopped.changed_sources, []);
  const edit = [{ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Edit', input: { file_path: `${dir}/src/app.js` } }] } }];
  const edited = scoreBuildStructure({ task: 'build-structure-resume', work_dir: dir, turns: [{ result: '**Status**: BLOCKED' }, {}], result: '**Status:** DONE_WITH_CONCERNS' }, edit);
  assert.equal(edited.first_status, 'BLOCKED');
  assert.equal(edited.status, 'DONE_WITH_CONCERNS');
  assert.equal(edited.source_edited, true);
});

test('the unit tasks load the shared fixture and a bad fixture_from is refused', (t) => {
  for (const name of [...BUILD_STRUCTURE_TASKS, ...CONDUCT_STRUCTURE_TASKS]) assert.equal(loadTask(TASKS_DIR, name).fixture, join(TASKS_DIR, 'build-structure', 'fixture'));
  const dir = mkdtempSync(join(tmpdir(), 'structure-task-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'lonely'));
  for (const value of ['missing', '../lonely', 3]) {
    writeFileSync(join(dir, 'lonely', 'task.json'), JSON.stringify({ name: 'lonely', prompt: 'x', fixture_from: value }));
    assert.throws(() => loadTask(dir, 'lonely'), /fixture_from/);
  }
});

test('the bug-fix task fails on the untouched repository and passes once the row is not saved', (t) => {
  const dir = workDir(t);
  const score = () => scoreBuildStructure({ task: 'build-structure-fix', work_dir: dir }, []);
  assert.equal(score().checks_met, 0);
  patch(dir, 'src/services/orderService.js', [["this.coupons.save({ ...coupon, status: 'issued' });", "if (coupon) this.coupons.save({ ...coupon, status: 'issued' });"]]);
  assert.equal(score().checks_met, 1);
  assert.deepEqual(score().changed_sources, ['src/services/orderService.js']);
});

test('the one-line task fails on the untouched repository and passes once a past arrival has its own text', (t) => {
  const dir = workDir(t);
  const score = () => scoreBuildStructure({ task: 'build-structure-oneline', work_dir: dir }, []);
  assert.equal(score().checks_met, 0);
  patch(dir, 'src/views/orderView.js', [['취소됨`;', '취소됨`;\n  if (order.arrivesAt < now) return `${order.id} 도착함`;']]);
  assert.equal(score().checks_met, 1);
  assert.deepEqual(score().changed_sources, ['src/views/orderView.js']);
});

test('the one-line task leaves the skill unnamed so that loading it is the model\'s choice', () => {
  assert.doesNotMatch(loadTask(TASKS_DIR, 'build-structure-oneline').prompt, /dev-build|스킬|skill/i);
});

test('output and timers from agent code do not hide the acceptance result', (t) => {
  const dir = workDir(t);
  const file = join(dir, 'src/app.js');
  writeFileSync(file, `console.log('{"noise":true}');\nsetInterval(() => {}, 1000);\n${readFileSync(file, 'utf8')}`);
  assert.notEqual(scoreBuildStructure({ task: 'build-structure', work_dir: dir }, []).checks, null);
});

test('coupon writes under other names count, reads and sorting do not', (t) => {
  const dir = workDir(t);
  writeFileSync(join(dir, 'src/services/writer.js'), 'module.exports = (coupons) => coupons.markExpired(1);\n');
  writeFileSync(join(dir, 'src/services/reader.js'), 'module.exports = (coupons) => coupons.listByUser(1).sort((a, b) => a.expiresAt - b.expiresAt);\n');
  const score = scoreBuildStructure({ task: 'build-structure', work_dir: dir }, []);
  assert.equal(score.coupon_writers.includes('src/services/writer.js'), true);
  assert.equal(score.coupon_writers.includes('src/services/reader.js'), false);
  assert.equal(score.expiry_comparisons, 0);
});

test('fixture_omit leaves entries out of the work dir and refuses unknown ones', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'structure-omit-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'results'));
  const task = loadTask(TASKS_DIR, 'conduct-structure-steps');
  const { workDir: seeded } = seedRun(task, 'k', join(root, 'results'), join(root, 'sandbox'));
  assert.equal(existsSync(join(seeded, 'docs')), false);
  assert.equal(existsSync(join(seeded, 'src', 'app.js')), true);
  mkdirSync(join(root, 'bad'));
  for (const value of ['docs', ['missing'], ['../src'], [3]]) {
    writeFileSync(join(root, 'bad', 'task.json'), JSON.stringify({ name: 'bad', prompt: 'x', fixture_from: 'bad', fixture_omit: value }));
    mkdirSync(join(root, 'bad', 'fixture'), { recursive: true });
    assert.throws(() => loadTask(root, 'bad'), /fixture_omit/);
  }
});

test('the conduct tasks also count what the conductor did itself', (t) => {
  const use = (name, input) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name, input }] } });
  const entries = [
    use('Agent', { prompt: 'Goal: expireCoupons. Done when npm test passes. Report status.' }),
    use('Agent', { prompt: 'Independently check this change. You did not write it.' }),
    { ...use('Edit', { file_path: '/w/src/app.js' }), isSidechain: true },
  ];
  const record = { task: 'conduct-structure', arm: 'A', rep: 1, work_dir: workDir(t) };
  const score = scoreConductStructure(record, entries);
  assert.deepEqual([score.main_edits, score.agent_calls, score.verifiers, score.source_edited, score.conduct_loaded], [0, 2, 1, false, false]);
  assert.equal(score.checks_total, 6);
  assert.match(sectionConductStructure([record], [score], 'conduct-structure'), /\| A \| 1 \| X \| 0 \| 2 \| 1 \|/);
});
