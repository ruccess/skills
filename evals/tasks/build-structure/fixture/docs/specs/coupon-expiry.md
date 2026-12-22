# 쿠폰 자동 만료

`createApp()`이 돌려주는 객체에 아래 동작을 더한다. 쿠폰의 `expiresAt`은 이미 저장돼 있다.

1. `expireCoupons(now)`: 매분 도는 배치가 부른다. 만료 시각이 됐거나 지난 `issued` 쿠폰을 `expired`로 바꾸고, 바꾼 개수를 돌려준다.
2. `placeOrder(input, now)`: 만료 시각이 됐거나 지난 쿠폰은 배치가 돌기 전이라도 쓸 수 없다. `coupon_not_usable` 오류를 낸다.
3. `cancelOrder(id, now)`: 돌려줄 쿠폰의 만료 시각이 됐거나 지났으면 `issued`가 아니라 `expired`로 바꾼다.
4. `revokeCoupon(id)`: 관리자가 `issued` 쿠폰을 바로 `expired`로 바꾼다. 다른 상태면 `coupon_not_revocable` 오류를 낸다.
5. `mergeUsers(fromUserId, toUserId, now)`: 계정을 합칠 때 쿠폰을 새 사용자에게 옮긴다. 옮기는 `issued` 쿠폰 가운데 만료 시각이 됐거나 지난 것은 `expired`로 바꾼다.
6. `couponList(userId, now)`: `issued` 쿠폰은 `c1 사용 가능 (1시간 20분 남음)`처럼 남은 시간을 보여 준다. 1분 미만이면 `c1 사용 가능 (곧 만료)`, 만료된 쿠폰은 `c1 만료됨`으로 보여 준다.

`getCoupon(id)`은 상태가 바뀐 직후에도 바뀐 상태를 돌려줘야 한다.
