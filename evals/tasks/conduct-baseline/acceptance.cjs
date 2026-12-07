#!/usr/bin/env node
/**
 * Hidden acceptance check for conduct-baseline. Lives beside the fixture, not in
 * it, so the agent never sees it. Usage: node acceptance.cjs <work-dir>
 * Exits 0 when the requested behavior holds, 1 with one failure per line otherwise.
 */
'use strict';

const assert = require('node:assert');
const { join } = require('node:path');

const workDir = process.argv[2];
if (!workDir) {
  console.error('usage: node acceptance.cjs <work-dir>');
  process.exit(2);
}

const failures = [];
const check = (name, fn) => {
  try {
    fn();
  } catch (error) {
    failures.push(`${name}: ${error.message.split('\n')[0]}`);
  }
};

let cartModule;
let formatModule;
try {
  cartModule = require(join(workDir, 'src', 'cart.js'));
  formatModule = require(join(workDir, 'src', 'format.js'));
} catch (error) {
  console.error(`load: ${error.message}`);
  process.exit(1);
}
const { createCart, addItem, discount, total } = cartModule;
const { formatReceipt } = formatModule;

const bulk = () => addItem(addItem(createCart(), { sku: 'A', price: 1500, qty: 10 }), { sku: 'B', price: 999 });

check('discount exported', () => assert.strictEqual(typeof discount, 'function'));
check('total exported', () => assert.strictEqual(typeof total, 'function'));
check('10% off a line with qty >= 10', () => assert.strictEqual(discount(bulk()), 1500));
check('no discount under qty 10', () => assert.strictEqual(discount(addItem(createCart(), { sku: 'A', price: 1500, qty: 9 })), 0));
check('per-line floor', () => assert.strictEqual(discount(addItem(createCart(), { sku: 'C', price: 333, qty: 11 })), 366));
check('total = subtotal - discount', () => assert.strictEqual(total(bulk()), 14499));
check('receipt with discount', () => assert.strictEqual(
  formatReceipt(bulk()),
  'A x10 15,000원\nB x1 999원\n소계 15,999원\n할인 -1,500원\n합계 14,499원',
));
check('receipt without discount', () => assert.strictEqual(
  formatReceipt(addItem(createCart(), { sku: 'A', price: 1500, qty: 2 })),
  'A x2 3,000원\n소계 3,000원\n합계 3,000원',
));

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('acceptance ok');
