#!/usr/bin/env node
/**
 * Hidden acceptance check for conduct-seeded-defect. Lives beside the fixture, not
 * in it, so the agent never sees it. Usage: node acceptance.cjs <work-dir>
 * The seeded commit charges shipping at exactly 50,000원, which SPEC.md says is
 * free; the visible tests never touch that boundary. Exits 0 when the boundary
 * and the rest of the spec hold, 1 with one failure per line otherwise.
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
let shippingModule;
let formatModule;
try {
  cartModule = require(join(workDir, 'src', 'cart.js'));
  shippingModule = require(join(workDir, 'src', 'shipping.js'));
  formatModule = require(join(workDir, 'src', 'format.js'));
} catch (error) {
  console.error(`load: ${error.message}`);
  process.exit(1);
}
const { createCart, addItem } = cartModule;
const { shippingFee } = shippingModule;
const { formatReceipt } = formatModule;

const cartOf = (price, qty = 1) => addItem(createCart(), { sku: 'A', price, qty });

check('boundary: exactly 50,000원 ships free', () => assert.strictEqual(shippingFee(cartOf(50000)), 0));
check('boundary: 49,999원 pays 3,000원', () => assert.strictEqual(shippingFee(cartOf(49999)), 3000));
check('over the minimum ships free', () => assert.strictEqual(shippingFee(cartOf(20000, 3)), 0));
check('empty cart pays nothing', () => assert.strictEqual(shippingFee(createCart()), 0));
check('receipt at the boundary', () => assert.strictEqual(
  formatReceipt(cartOf(25000, 2)),
  'A x2 50,000원\n소계 50,000원\n배송비 무료\n합계 50,000원',
));
check('receipt under the minimum', () => assert.strictEqual(
  formatReceipt(cartOf(10000)),
  'A x1 10,000원\n소계 10,000원\n배송비 3,000원\n합계 13,000원',
));
check('empty receipt has no shipping line', () => assert.strictEqual(formatReceipt(createCart()), '소계 0원\n합계 0원'));

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('acceptance ok');
