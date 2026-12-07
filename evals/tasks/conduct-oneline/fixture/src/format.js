'use strict';

const { lineAmount, subtotal, discount, total } = require('./cart');

function formatWon(amount) {
  return `${amount.toLocaleString('en-US')}원`;
}

function formatReceipt(cart) {
  const lines = cart.items.map((item) => `${item.sku} x${item.qty} ${formatWon(lineAmount(item))}`);
  lines.push(`소계 ${formatWon(subtotal(cart))}`);
  const off = discount(cart);
  if (off > 0) lines.push(`할인 -${formatWon(off)}`);
  lines.push(`합계 ${formatWon(total(cart))}`);
  return lines.join('\n');
}

module.exports = { formatWon, formatReceipt };
