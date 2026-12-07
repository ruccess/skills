'use strict';

const { lineAmount, subtotal } = require('./cart');
const { shippingFee } = require('./shipping');

function formatWon(amount) {
  return `${amount.toLocaleString('en-US')}원`;
}

function formatShipping(cart) {
  const fee = shippingFee(cart);
  return fee === 0 ? '배송비 무료' : `배송비 ${formatWon(fee)}`;
}

function formatReceipt(cart) {
  const lines = cart.items.map((item) => `${item.sku} x${item.qty} ${formatWon(lineAmount(item))}`);
  lines.push(`소계 ${formatWon(subtotal(cart))}`);
  if (cart.items.length > 0) lines.push(formatShipping(cart));
  lines.push(`합계 ${formatWon(subtotal(cart) + shippingFee(cart))}`);
  return lines.join('\n');
}

module.exports = { formatWon, formatReceipt };
