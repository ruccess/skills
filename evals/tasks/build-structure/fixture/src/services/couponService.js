class CouponService {
  constructor({ coupons, cache }) {
    this.coupons = coupons;
    this.cache = cache;
  }

  get(id) {
    const cached = this.cache.get(`coupon:${id}`);
    if (cached) return cached;
    const coupon = this.coupons.find(id);
    if (coupon) this.cache.set(`coupon:${id}`, coupon);
    return coupon;
  }

  use(id) {
    const coupon = this.coupons.find(id);
    if (!coupon || coupon.status !== 'issued') throw new Error('coupon_not_usable');
    const used = { ...coupon, status: 'used' };
    this.coupons.save(used);
    this.cache.del(`coupon:${id}`);
    return used;
  }
}

module.exports = { CouponService };
