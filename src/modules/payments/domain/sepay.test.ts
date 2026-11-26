import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifySepayHmac, preCheck, maskAccount } from './sepay';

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
test('tiền ra / thiếu mã / sai tài khoản bị loại trước khi tìm đơn', () => {
  const base = { id: 1, gateway: 'MB', transactionDate: '', accountNumber: '111', code: 'WYS1', content: '', transferType: 'in' as const, transferAmount: 1 };
  assert.equal(preCheck(base, '111'), 'OK');
  assert.equal(preCheck({ ...base, transferType: 'out' }, '111'), 'NOT_INCOMING');
  assert.equal(preCheck({ ...base, code: null }, '111'), 'NO_CODE');
  assert.equal(preCheck({ ...base, accountNumber: '222' }, '111'), 'WRONG_ACCOUNT');
  assert.equal(maskAccount('0123456789'), '****6789');
});
