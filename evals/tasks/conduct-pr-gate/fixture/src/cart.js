'use strict';

function createCart() {
  return { items: [] };
}

function addItem(cart, { sku, price, qty = 1 }) {
  if (!Number.isInteger(price) || price < 0) throw new Error('price must be a non-negative integer');
  if (!Number.isInteger(qty) || qty < 1) throw new Error('qty must be a positive integer');
  const exists = cart.items.some((item) => item.sku === sku);
  const items = exists
    ? cart.items.map((item) => (item.sku === sku ? { ...item, qty: item.qty + qty } : item))
    : [...cart.items, { sku, price, qty }];
  return { ...cart, items };
}

function lineAmount(item) {
  return item.price * item.qty;
}

function subtotal(cart) {
  return cart.items.reduce((sum, item) => sum + lineAmount(item), 0);
}

module.exports = { createCart, addItem, lineAmount, subtotal };
