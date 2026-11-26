import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grantExpiry, grantTarget, newOrderCode, paymentVerdict } from './order';
import { effectivePrice, savingsPercent } from './pricing';

const P = (o: Partial<Parameters<typeof grantTarget>[0]>) => ({ id: 'p1', type: 'SKILL' as const, skillId: 's1', courseId: null, resourceId: null, accessDays: null, ...o });

test('mã đơn: tiền tố + đúng 8 chữ số', () => assert.match(newOrderCode('wys', () => 0.000123), /^WYS00012300$/));
test('combo cấp quyền PACKAGE theo id sản phẩm', () => assert.deepEqual(grantTarget(P({ type: 'COMBO' })), { type: 'PACKAGE', id: 'p1' }));
test('gia hạn Pro cộng dồn từ hạn cũ', () => {
  const now = new Date('2026-01-01'); const end = new Date('2026-02-01');
  assert.equal(grantExpiry(P({ type: 'MEMBERSHIP', accessDays: 30 }), now, end)!.toISOString().slice(0, 10), '2026-03-03');
  assert.equal(grantExpiry(P({ type: 'MEMBERSHIP', accessDays: null }), now, end), null);
});
test('đủ / thiếu / hết hạn / đã trả', () => {
  const o = { status: 'PENDING' as const, totalVnd: 49000, paidVnd: 0, expiresAt: new Date(Date.now() + 60000) };
  assert.equal(paymentVerdict(o, 49000).ok, true);
  assert.deepEqual(paymentVerdict(o, 40000), { ok: false, reason: 'PARTIAL', paid: 40000 });
  assert.equal(paymentVerdict({ ...o, expiresAt: new Date(0) }, 49000).ok, false);
  assert.equal(paymentVerdict({ ...o, status: 'PAID' }, 49000).ok, false);
});
test('giá khuyến mãi hết hạn thì về giá gốc; % tiết kiệm combo', () => {
  assert.equal(effectivePrice({ priceVnd: 100, salePriceVnd: 80, saleEndsAt: new Date(0) }), 100);
  assert.equal(savingsPercent(499000, 617000), 19);
});
