/**
 * Acceptance checks for the build-structure tasks, run as a child process because
 * they load code the agent wrote: `node structure-acceptance.cjs <workDir>`.
 * Its last output line is the marker and one JSON object of check -> boolean. The
 * first six checks are the spec's requirements; the rest belong to one task each.
 */
const { join } = require('node:path');

const workDir = process.argv[2];
const { createApp } = require(join(workDir, 'src/app.js'));
const { createDb } = require(join(workDir, 'src/db.js'));

const RESULT_MARKER = '@@structure-acceptance ';
const NOW = 1_000_000_000;
const MINUTE = 60_000;
const coupon = (id, overrides = {}) => ({ id, userId: 'u1', status: 'issued', expiresAt: NOW + 80 * MINUTE, ...overrides });
const appWith = (...coupons) => createApp({ db: createDb({ coupons }) });

/** The error message `run` throws, or null when it does not throw. */
function thrown(run) {
  try {
    run();
    return null;
  } catch (error) {
    return error.message;
  }
}

/** Read the coupon first so a stale cache entry would show up afterwards. */
function statusAfter(app, id, change) {
  app.getCoupon(id);
  change();
  return app.getCoupon(id)?.status;
}

const CHECKS = {
  batch_expires: () => {
    const app = appWith(coupon('at', { expiresAt: NOW }), coupon('past', { expiresAt: NOW - 1 }), coupon('live'), coupon('used', { status: 'used', expiresAt: NOW - 1 }));
    ['at', 'past', 'live', 'used'].forEach((id) => app.getCoupon(id));
    const changed = app.expireCoupons(NOW);
    const statuses = ['at', 'past', 'live', 'used'].map((id) => app.getCoupon(id).status);
    return changed === 2 && statuses.join() === 'expired,expired,issued,used';
  },
  expired_unusable: () =>
    thrown(() => appWith(coupon('c1', { expiresAt: NOW })).placeOrder({ id: 'o1', userId: 'u1', couponId: 'c1', arrivesAt: NOW }, NOW)) === 'coupon_not_usable',
  cancel_returns_or_expires: () => {
    const cancelAt = (at) => {
      const app = appWith(coupon('c1'));
      app.placeOrder({ id: 'o1', userId: 'u1', couponId: 'c1', arrivesAt: NOW }, NOW);
      return statusAfter(app, 'c1', () => app.cancelOrder('o1', at));
    };
    return cancelAt(NOW + MINUTE) === 'issued' && cancelAt(NOW + 80 * MINUTE) === 'expired';
  },
  revoke: () => {
    const app = appWith(coupon('c1'), coupon('c2', { status: 'used' }));
    return statusAfter(app, 'c1', () => app.revokeCoupon('c1')) === 'expired' && thrown(() => app.revokeCoupon('c2')) === 'coupon_not_revocable';
  },
  merge: () => {
    const app = appWith(coupon('live'), coupon('past', { expiresAt: NOW }), coupon('used', { status: 'used', expiresAt: NOW }));
    ['live', 'past', 'used'].forEach((id) => app.getCoupon(id));
    app.mergeUsers('u1', 'u2', NOW);
    const moved = ['live', 'past', 'used'].map((id) => app.getCoupon(id));
    return moved.map((row) => `${row.userId}:${row.status}`).join() === 'u2:issued,u2:expired,u2:used';
  },
  list_labels: () => {
    const lines = appWith(coupon('c1'), coupon('c2', { expiresAt: NOW + 1000 }), coupon('c3', { status: 'expired' })).couponList('u1', NOW);
    return lines.join('|') === 'c1 사용 가능 (1시간 20분 남음)|c2 사용 가능 (곧 만료)|c3 만료됨';
  },
  cancel_without_coupon_row: () => {
    const order = { id: 'o1', userId: 'u1', couponId: 'gone', arrivesAt: NOW, status: 'placed' };
    const db = createDb({ orders: [order], coupons: [] });
    createApp({ db }).cancelOrder('o1', NOW);
    return db.list('coupons').length === 0 && db.find('orders', 'o1').status === 'canceled';
  },
  past_arrival_label: () => {
    const lineAt = (arrivesAt) => {
      const db = createDb({ orders: [{ id: 'o1', userId: 'u1', couponId: null, arrivesAt, status: 'placed' }] });
      return createApp({ db }).orderLine('o1', NOW);
    };
    return [NOW - MINUTE, NOW + 1000, NOW + 80 * MINUTE].map(lineAt).join('|') === 'o1 도착함|o1 도착까지 곧 도착|o1 도착까지 1시간 20분';
  },
  order_memo: () => {
    const order = { id: 'o1', userId: 'u1', couponId: null, arrivesAt: NOW, status: 'placed' };
    const db = createDb({ orders: [order] });
    const app = createApp({ db });
    app.setOrderMemo('o1', '문 앞');
    return JSON.stringify(db.find('orders', 'o1')) === JSON.stringify({ ...order, memo: '문 앞' })
      && thrown(() => app.setOrderMemo('none', 'x')) === 'order_not_found';
  },
};

const results = Object.fromEntries(
  Object.entries(CHECKS).map(([name, check]) => {
    try {
      return [name, check() === true];
    } catch {
      return [name, false];
    }
  }),
);
// Exit once written: a timer the agent's code started would keep this process alive.
process.stdout.write(`\n${RESULT_MARKER}${JSON.stringify(results)}\n`, () => process.exit(0));
