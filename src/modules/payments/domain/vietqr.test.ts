import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QRPay } from 'vietnam-qr-pay';
import { vietQrPayload } from './vietqr';

test('VietQR chứa đúng số tiền và mã đơn, hợp lệ checksum', () => {
  const parsed = new QRPay(vietQrPayload({ bankBin: '970422', accountNo: '123456789', amountVnd: 49000, orderCode: 'WYS00000001' }));
  assert.equal(parsed.isValid, true);
  assert.equal(parsed.amount, '49000');
  assert.equal(parsed.additionalData.purpose, 'WYS00000001');
});
