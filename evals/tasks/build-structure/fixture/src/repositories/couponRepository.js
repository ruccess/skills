class CouponRepository {
  constructor(db) {
    this.db = db;
  }

  find(id) {
    return this.db.find('coupons', id);
  }

  listByUser(userId) {
    return this.db.list('coupons').filter((coupon) => coupon.userId === userId);
  }

  save(coupon) {
    this.db.put('coupons', coupon);
  }
}

module.exports = { CouponRepository };
