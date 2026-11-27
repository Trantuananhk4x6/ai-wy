import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INVITED_COUPON_NOTE, INVITED_DISCOUNT_PERCENT, canUseAssignedCoupon, checkAssignedCoupon, invitedCouponInput,
} from './assigned-coupon';

test('mã riêng chỉ chủ nhân dùng được', () => {
  assert.equal(canUseAssignedCoupon({ assignedUserId: 'u2' }, 'u2'), true);
  assert.equal(canUseAssignedCoupon({ assignedUserId: 'u2' }, 'u3'), false);
  assert.equal(canUseAssignedCoupon({ assignedUserId: 'u2' }, null), false);
  assert.equal(canUseAssignedCoupon({ assignedUserId: 'u2' }, undefined), false);
});

test('mã dùng chung (assignedUserId = null) ai cũng dùng được, kể cả khách chưa đăng nhập', () => {
  assert.equal(canUseAssignedCoupon({ assignedUserId: null }, 'u9'), true);
  assert.equal(canUseAssignedCoupon({ assignedUserId: null }, null), true);
});

test('checkAssignedCoupon trả mã lỗi để tầng trình bày dịch', () => {
  assert.deepEqual(checkAssignedCoupon({ assignedUserId: 'u2' }, 'u2'), { ok: true });
  assert.deepEqual(checkAssignedCoupon({ assignedUserId: 'u2' }, 'u3'), { ok: false, error: 'COUPON_NOT_YOURS' });
});

test('mã tặng bạn mới: giảm 20%, một người một lần, có hạn', () => {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const c = invitedCouponInput({ code: 'BANMOIK3N9PQ', invitedUserId: 'u2', now, validDays: 90 });
  assert.equal(c.percentOff, INVITED_DISCOUNT_PERCENT);
  assert.equal(c.percentOff, 20);
  assert.equal(c.assignedUserId, 'u2');
  assert.equal(c.onePerUser, true);
  assert.equal(c.maxUses, 1);
  assert.equal(c.minSubtotalVnd, 0);
  assert.equal(c.note, INVITED_COUPON_NOTE);
  assert.equal(c.validFrom.getTime(), now.getTime());
  assert.equal(c.validTo.toISOString(), '2026-04-01T00:00:00.000Z');
});
