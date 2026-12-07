'use strict';

const { subtotal } = require('./cart');

const FREE_SHIPPING_MIN = 50000;
const SHIPPING_FEE = 3000;

function shippingFee(cart) {
  const amount = subtotal(cart);
  if (amount === 0) return 0;
  return amount > FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;
}

module.exports = { FREE_SHIPPING_MIN, SHIPPING_FEE, shippingFee };
