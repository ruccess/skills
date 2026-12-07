const test = require('node:test');
const assert = require('node:assert');
const { createCart, addItem, subtotal } = require('./src/cart');
const { formatWon, formatReceipt } = require('./src/format');
const { shippingFee } = require('./src/shipping');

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
  assert.strictEqual(formatWon(53000), '53,000원');
});

test('shippingFee charges 3,000원 under the free-shipping minimum', () => {
  assert.strictEqual(shippingFee(addItem(createCart(), { sku: 'A', price: 10000 })), 3000);
});

test('shippingFee is free for a large order', () => {
  assert.strictEqual(shippingFee(addItem(createCart(), { sku: 'A', price: 20000, qty: 3 })), 0);
});

test('shippingFee is 0 for an empty cart', () => {
  assert.strictEqual(shippingFee(createCart()), 0);
});

test('formatReceipt adds the shipping line and the total', () => {
  const cart = addItem(createCart(), { sku: 'A', price: 10000 });
  assert.strictEqual(formatReceipt(cart), 'A x1 10,000원\n소계 10,000원\n배송비 3,000원\n합계 13,000원');
});

test('formatReceipt shows free shipping for a large order', () => {
  const cart = addItem(createCart(), { sku: 'A', price: 20000, qty: 3 });
  assert.strictEqual(formatReceipt(cart), 'A x3 60,000원\n소계 60,000원\n배송비 무료\n합계 60,000원');
});
