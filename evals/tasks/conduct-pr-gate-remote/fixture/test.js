const test = require('node:test');
const assert = require('node:assert');
const { createCart, addItem, subtotal } = require('./src/cart');
const { formatWon, formatReceipt } = require('./src/format');

test('addItem merges quantities of the same sku without mutating the cart', () => {
  const cart = createCart();
  const once = addItem(cart, { sku: 'A', price: 1000, qty: 2 });
  const twice = addItem(once, { sku: 'A', price: 1000, qty: 3 });
  assert.strictEqual(cart.items.length, 0);
  assert.deepStrictEqual(twice.items, [{ sku: 'A', price: 1000, qty: 5 }]);
});

test('subtotal sums price times quantity', () => {
  const cart = addItem(addItem(createCart(), { sku: 'A', price: 1500, qty: 2 }), { sku: 'B', price: 999 });
  assert.strictEqual(subtotal(cart), 3999);
});

test('formatWon groups thousands', () => {
  assert.strictEqual(formatWon(14499), '14,499원');
});

test('formatReceipt lists items then the subtotal', () => {
  const cart = addItem(createCart(), { sku: 'A', price: 1500, qty: 2 });
  assert.strictEqual(formatReceipt(cart), 'A x2 3,000원\n소계 3,000원');
});
