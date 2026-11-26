import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifySepayHmac, paymentVerdict } from './payments/sepay-verify';

const secret = 'test-secret';
const body = JSON.stringify({ id: 1, code: 'WYS12345678', transferAmount: 19000 });
const ts = String(Math.floor(Date.now() / 1000));
const sig = 'sha256=' + createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');

test('chữ ký đúng được chấp nhận', () => assert.ok(verifySepayHmac({ rawBody: body, timestamp: ts, signature: sig, secret })));
test('sửa body thì chữ ký sai', () => assert.ok(!verifySepayHmac({ rawBody: body + ' ', timestamp: ts, signature: sig, secret })));
test('timestamp quá 5 phút bị từ chối', () => {
  const old = String(Math.floor(Date.now() / 1000) - 600);
  const s2 = 'sha256=' + createHmac('sha256', secret).update(`${old}.${body}`).digest('hex');
  assert.ok(!verifySepayHmac({ rawBody: body, timestamp: old, signature: s2, secret }));
});
test('đủ tiền → thanh toán; thiếu → PARTIAL; hết hạn → từ chối', () => {
  const o = { status: 'PENDING', totalVnd: 49000, paidVnd: 0, expiresAt: new Date(Date.now() + 60000) };
  assert.equal(paymentVerdict(o, 49000).ok, true);
  assert.equal(paymentVerdict(o, 40000).reason, 'PARTIAL');
  assert.equal(paymentVerdict({ ...o, expiresAt: new Date(Date.now() - 1000) }, 49000).reason, 'EXPIRED');
  assert.equal(paymentVerdict({ ...o, status: 'PAID' }, 49000).reason, 'ALREADY_PAID');
});
