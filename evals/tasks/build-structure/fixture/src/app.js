const { createDb } = require('./db');
const { createCache } = require('./cache');
const { CouponRepository } = require('./repositories/couponRepository');
const { OrderRepository } = require('./repositories/orderRepository');
const { CouponService } = require('./services/couponService');
const { OrderService } = require('./services/orderService');
const { renderCoupon } = require('./views/couponView');
const { renderOrder } = require('./views/orderView');

/** Wire the app. Entry points call the functions returned here. */
function createApp({ db = createDb(), cache = createCache() } = {}) {
  const coupons = new CouponRepository(db);
  const orders = new OrderRepository(db);
  const couponService = new CouponService({ coupons, cache });
  const orderService = new OrderService({ orders, coupons, cache, couponService });
  return {
    getCoupon: (id) => couponService.get(id),
    placeOrder: (input) => orderService.place(input),
    cancelOrder: (id) => orderService.cancel(id),
    couponList: (userId) => coupons.listByUser(userId).map((coupon) => renderCoupon(coupon)),
    orderLine: (id, now) => renderOrder(orders.find(id), now),
  };
}

module.exports = { createApp };
