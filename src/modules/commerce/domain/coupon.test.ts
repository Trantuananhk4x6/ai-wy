import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCoupon, normalizeCode, validateCouponInput, type CouponRule } from './coupon';

const base: CouponRule = { code: 'SV20', percentOff: 20, amountOff: null, minSubtotalVnd: 0, maxUses: null, used: 0, onePerUser: true, validFrom: null, validTo: null, isActive: true, assignedUserId: null };

test('giảm 20% làm tròn nghìn đồng', () => assert.deepEqual(evaluateCoupon(base, 299000, false, 'u1'), { ok: true, discount: 60000 }));
test('giảm tiền cố định không vượt tạm tính', () => assert.deepEqual(evaluateCoupon({ ...base, percentOff: null, amountOff: 50000 }, 29000, false, 'u1'), { ok: true, discount: 29000 }));
test('hết hạn / hết lượt / đã dùng / chưa đủ đơn tối thiểu', () => {
  assert.deepEqual(evaluateCoupon({ ...base, validTo: new Date(0) }, 100000, false, 'u1'), { ok: false, error: 'COUPON_EXPIRED' });
  assert.deepEqual(evaluateCoupon({ ...base, maxUses: 5, used: 5 }, 100000, false, 'u1'), { ok: false, error: 'COUPON_USED_UP' });
  assert.deepEqual(evaluateCoupon(base, 100000, true, 'u1'), { ok: false, error: 'COUPON_ALREADY_USED' });
  assert.deepEqual(evaluateCoupon({ ...base, minSubtotalVnd: 200000 }, 100000, false, 'u1'), { ok: false, error: 'COUPON_MIN_SUBTOTAL' });
  assert.deepEqual(evaluateCoupon(null, 1, false, 'u1'), { ok: false, error: 'COUPON_NOT_FOUND' });
});

// Mã riêng của một người (thưởng giới thiệu, đổi XP) – người khác biết mã cũng không dùng được.
const rieng: CouponRule = { ...base, code: 'BANMOI7KQ2', assignedUserId: 'u2' };

test('mã riêng: đúng chủ dùng được', () => assert.deepEqual(evaluateCoupon(rieng, 299000, false, 'u2'), { ok: true, discount: 60000 }));
test('mã riêng: người khác và khách chưa đăng nhập đều bị từ chối', () => {
  assert.deepEqual(evaluateCoupon(rieng, 299000, false, 'u3'), { ok: false, error: 'COUPON_NOT_YOURS' });
  assert.deepEqual(evaluateCoupon(rieng, 299000, false, null), { ok: false, error: 'COUPON_NOT_YOURS' });
});
test('mã dùng chung thì ai cũng dùng được, kể cả khách chưa đăng nhập', () => {
  assert.deepEqual(evaluateCoupon(base, 299000, false, null), { ok: true, discount: 60000 });
});
test('chuẩn hóa mã và kiểm tra dữ liệu admin nhập', () => {
  assert.equal(normalizeCode(' sv 20 '), 'SV20');
  assert.equal(validateCouponInput({ code: 'SV20', percentOff: 20, amountOff: null }), null);
  assert.notEqual(validateCouponInput({ code: 'SV20', percentOff: 20, amountOff: 1000 }), null);
  assert.notEqual(validateCouponInput({ code: 'sv', percentOff: 20, amountOff: null }), null);
});
