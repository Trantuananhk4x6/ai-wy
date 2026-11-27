import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasFreeSeat, isOverSubscribed, MAX_SEATS, normalizeSeatsTotal, pickSeatPlan, remainingSeats, seatExpiry, type SeatPlan } from './seats';

test('ghế còn lại = đã mua − entitlements còn hiệu lực, không bao giờ âm', () => {
  assert.equal(remainingSeats({ seatsTotal: 10, seatsUsed: 4 }), 6);
  assert.equal(remainingSeats({ seatsTotal: 10, seatsUsed: 10 }), 0);
  assert.equal(remainingSeats({ seatsTotal: 10, seatsUsed: 12 }), 0);
});

test('hết ghế thì không nhận thêm lời mời; thu hồi xong là có ghế trống', () => {
  assert.equal(hasFreeSeat({ seatsTotal: 3, seatsUsed: 2 }), true);
  assert.equal(hasFreeSeat({ seatsTotal: 3, seatsUsed: 3 }), false);
  assert.equal(hasFreeSeat({ seatsTotal: 0, seatsUsed: 0 }), false);
  // thu hồi 1 ghế (revoked_at) → seatsUsed giảm → cấp lại được cho người khác
  assert.equal(hasFreeSeat({ seatsTotal: 3, seatsUsed: 2 }), true);
  assert.equal(isOverSubscribed({ seatsTotal: 3, seatsUsed: 4 }), true);
  assert.equal(isOverSubscribed({ seatsTotal: 3, seatsUsed: 3 }), false);
});

test('seats_total phải là số nguyên không âm, có trần', () => {
  assert.equal(normalizeSeatsTotal(25), 25);
  assert.equal(normalizeSeatsTotal('30'), 30);
  assert.equal(normalizeSeatsTotal(0), 0);
  assert.equal(normalizeSeatsTotal(-1), null);
  assert.equal(normalizeSeatsTotal(2.5), null);
  assert.equal(normalizeSeatsTotal('nhiều'), null);
  assert.equal(normalizeSeatsTotal(MAX_SEATS + 1), null);
  assert.equal(normalizeSeatsTotal(null), null);
});

test('hạn ghế tính từ lúc nhận lời mời; không có accessDays = trọn đời', () => {
  const now = new Date('2026-01-01T00:00:00.000Z');
  assert.equal(seatExpiry({ accessDays: null }, now), null);
  assert.equal(seatExpiry({ accessDays: 30 }, now)!.toISOString(), '2026-01-31T00:00:00.000Z');
});

test('gói ghế: ưu tiên Pro → combo → món đầu tiên; không có đơn đã trả thì null', () => {
  const plan = (resourceType: SeatPlan['resourceType'], id: string): SeatPlan => ({ productId: id, resourceType, resourceId: id, accessDays: null });
  assert.equal(pickSeatPlan([]), null);
  assert.equal(pickSeatPlan([plan('COURSE', 'c1'), plan('MEMBERSHIP', 'pro'), plan('PACKAGE', 'cb')])!.resourceId, 'pro');
  assert.equal(pickSeatPlan([plan('COURSE', 'c1'), plan('PACKAGE', 'cb')])!.resourceId, 'cb');
  assert.equal(pickSeatPlan([plan('COURSE', 'c1'), plan('SKILL', 's1')])!.resourceId, 'c1');
});
