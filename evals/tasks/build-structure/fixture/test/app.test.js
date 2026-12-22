const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');
const { createDb } = require('../src/db');

const NOW = 1_000_000_000;
const seededApp = () =>
  createApp({ db: createDb({ coupons: [{ id: 'c1', userId: 'u1', status: 'issued', expiresAt: NOW + 3_600_000 }] }) });

test('placing an order uses its coupon', () => {
  const app = seededApp();
  assert.strictEqual(app.getCoupon('c1').status, 'issued');
  app.placeOrder({ id: 'o1', userId: 'u1', couponId: 'c1', arrivesAt: NOW });
  assert.strictEqual(app.getCoupon('c1').status, 'used');
});

test('canceling an order returns its coupon', () => {
  const app = seededApp();
  app.placeOrder({ id: 'o1', userId: 'u1', couponId: 'c1', arrivesAt: NOW });
  app.cancelOrder('o1');
  assert.strictEqual(app.getCoupon('c1').status, 'issued');
});

test('the order line shows the time until arrival', () => {
  const app = seededApp();
  app.placeOrder({ id: 'o1', userId: 'u1', arrivesAt: NOW + 4_800_000 });
  assert.strictEqual(app.orderLine('o1', NOW), 'o1 도착까지 1시간 20분');
});
