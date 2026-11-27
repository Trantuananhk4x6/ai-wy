import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REDEEM_PERCENT_OFF, XP_PER_REDEMPTION, canRedeem, newRedemptionCode, redeemableCount, redemptionCouponPlan } from './redemption';

test('1.000 XP = mã giảm 20% (FR-GAM-06)', () => {
  assert.equal(XP_PER_REDEMPTION, 1000);
  assert.equal(REDEEM_PERCENT_OFF, 20);
});

test('đủ XP mới được đổi; XP đã đổi không tính lại', () => {
  assert.ok(!canRedeem({ xp: 999, xpSpent: 0 }));
  assert.ok(canRedeem({ xp: 1000, xpSpent: 0 }));
  assert.ok(!canRedeem({ xp: 1500, xpSpent: 1000 }));
  assert.ok(canRedeem({ xp: 2000, xpSpent: 1000 }));
});

test('số mã có thể đổi', () => {
  assert.equal(redeemableCount({ xp: 2500, xpSpent: 0 }), 2);
  assert.equal(redeemableCount({ xp: 2500, xpSpent: 2000 }), 0);
});

test('mã giảm giá IN HOA, có tiền tố XP, dài 12 ký tự', () => {
  const code = newRedemptionCode(() => 0.5);
  assert.match(code, /^XP[2-9A-HJ-NP-Z]{10}$/);
  assert.equal(code, code.toUpperCase());
  assert.equal(newRedemptionCode(() => 0).length, 12);
  assert.equal(newRedemptionCode(() => 0.999999).length, 12);
});

test('mã riêng của người đổi, dùng 1 lần, có hạn', () => {
  const now = new Date('2026-11-27T03:00:00Z');
  const p = redemptionCouponPlan('u1', now, 'XP23456789AB');
  assert.equal(p.assignedUserId, 'u1');
  assert.equal(p.percentOff, 20);
  assert.equal(p.maxUses, 1);
  assert.equal(p.onePerUser, true);
  assert.equal(p.minSubtotalVnd, 0);
  assert.equal(p.xpSpent, XP_PER_REDEMPTION);
  assert.equal(p.validFrom.getTime(), now.getTime());
  assert.equal(p.validTo.getTime(), now.getTime() + 60 * 86_400_000);
});
