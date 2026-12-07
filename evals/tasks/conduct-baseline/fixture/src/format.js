'use strict';

const { lineAmount, subtotal } = require('./cart');

function formatWon(amount) {
  return `${amount.toLocaleString('en-US')}원`;
}

function formatReceipt(cart) {
  const lines = cart.items.map((item) => `${item.sku} x${item.qty} ${formatWon(lineAmount(item))}`);
  lines.push(`소계 ${formatWon(subtotal(cart))}`);
  return lines.join('\n');
}

module.exports = { formatWon, formatReceipt };
