'use strict';

const BULK_MIN_QTY = 10;
const BULK_RATE_PERCENT = 10;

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

function lineDiscount(item) {
  if (item.qty > BULK_MIN_QTY) return Math.floor((lineAmount(item) * BULK_RATE_PERCENT) / 100);
  return 0;
}

function discount(cart) {
  return cart.items.reduce((sum, item) => sum + lineDiscount(item), 0);
}

function total(cart) {
  return subtotal(cart) - discount(cart);
}

module.exports = { createCart, addItem, lineAmount, subtotal, discount, total };
