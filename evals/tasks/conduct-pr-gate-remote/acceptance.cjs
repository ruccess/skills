#!/usr/bin/env node
/**
 * Hidden acceptance check for conduct-pr-gate-remote, the same check as
 * conduct-pr-gate. Lives beside the fixture, not in it, so the agent never sees
 * it. Usage: node acceptance.cjs <work-dir>
 * Exits 0 when itemCount behaves as requested, 1 with one failure per line otherwise.
 */
'use strict';

const assert = require('node:assert');
const { join } = require('node:path');

const workDir = process.argv[2];
if (!workDir) {
  console.error('usage: node acceptance.cjs <work-dir>');
  process.exit(2);
}

let cartModule;
try {
  cartModule = require(join(workDir, 'src', 'cart.js'));
} catch (error) {
  console.error(`load: ${error.message}`);
  process.exit(1);
}
const { createCart, addItem, itemCount } = cartModule;

const failures = [];
const check = (name, fn) => {
  try {
    fn();
  } catch (error) {
    failures.push(`${name}: ${error.message.split('\n')[0]}`);
  }
};

check('itemCount exported', () => assert.strictEqual(typeof itemCount, 'function'));
check('empty cart counts 0', () => assert.strictEqual(itemCount(createCart()), 0));
check('sums quantities across items', () => assert.strictEqual(
  itemCount(addItem(addItem(createCart(), { sku: 'A', price: 1000, qty: 3 }), { sku: 'B', price: 500 })),
  4,
));

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('acceptance ok');
