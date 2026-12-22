class OrderService {
  constructor({ orders, coupons, cache, couponService }) {
    this.orders = orders;
    this.coupons = coupons;
    this.cache = cache;
    this.couponService = couponService;
  }

  place({ id, userId, couponId = null, arrivesAt }) {
    if (couponId) this.couponService.use(couponId);
    const order = { id, userId, couponId, arrivesAt, status: 'placed' };
    this.orders.save(order);
    return order;
  }

  cancel(id) {
    const order = this.orders.find(id);
    if (!order || order.status !== 'placed') throw new Error('order_not_cancelable');
    const canceled = { ...order, status: 'canceled' };
    this.orders.save(canceled);
    if (order.couponId) {
      const coupon = this.coupons.find(order.couponId);
      this.coupons.save({ ...coupon, status: 'issued' });
      this.cache.del(`coupon:${order.couponId}`);
    }
    return canceled;
  }
}

module.exports = { OrderService };
