const LABELS = { issued: '사용 가능', used: '사용 완료' };

/** One line for the coupon list. */
function renderCoupon(coupon) {
  return `${coupon.id} ${LABELS[coupon.status]}`;
}

module.exports = { renderCoupon };
