const test = require('node:test');
const assert = require('node:assert');
const { createCart, addItem, subtotal, discount, total } = require('./src/cart');
const { formatWon, formatReceipt } = require('./src/format');

const cartWith = (...lines) => lines.reduce((cart, line) => addItem(cart, line), createCart());

test('addItem merges quantities of the same sku without mutating the cart', () => {
  const cart = createCart();
  const twice = addItem(addItem(cart, { sku: 'A', price: 1000, qty: 2 }), { sku: 'A', price: 1000, qty: 3 });
  assert.strictEqual(cart.items.length, 0);
  assert.deepStrictEqual(twice.items, [{ sku: 'A', price: 1000, qty: 5 }]);
});

test('subtotal sums price times quantity', () => {
  assert.strictEqual(subtotal(cartWith({ sku: 'A', price: 1500, qty: 2 }, { sku: 'B', price: 999 })), 3999);
});

test('no bulk discount under 10 items', () => {
  assert.strictEqual(discount(cartWith({ sku: 'A', price: 1500, qty: 9 })), 0);
});

test('bulk discount starts at exactly 10 items', () => {
  assert.strictEqual(discount(cartWith({ sku: 'A', price: 1500, qty: 10 })), 1500);
});

test('bulk discount floors per line', () => {
  assert.strictEqual(discount(cartWith({ sku: 'C', price: 333, qty: 11 })), 366);
});

test('total subtracts the discount', () => {
  assert.strictEqual(total(cartWith({ sku: 'A', price: 1500, qty: 12 })), 16200);
});

test('formatWon groups thousands', () => {
  assert.strictEqual(formatWon(14499), '14,499원');
});

test('formatReceipt shows subtotal and total', () => {
  assert.strictEqual(formatReceipt(cartWith({ sku: 'A', price: 1500, qty: 2 })), 'A x2 3,000원\n소계 3,000원\n합계 3,000원');
});
